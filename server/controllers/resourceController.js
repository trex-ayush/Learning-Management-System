const asyncHandler = require('express-async-handler');
const mongoose = require('mongoose');
const Resource = require('../models/Resource');
const Course = require('../models/Course');
const Progress = require('../models/Progress');
const CourseTeacher = require('../models/CourseTeacher');

// Course / section / lecture linking fields from a request body
const buildLinkFields = ({ linkedType, sectionId, lectureId }) => ({
    linkedType: linkedType || 'course',
    sectionId: linkedType === 'section' || linkedType === 'lecture' ? (sectionId || null) : null,
    lectureId: linkedType === 'lecture' ? (lectureId || null) : null
});

// File fields for an uploaded multer file
const buildFileFields = (file) => ({
    fileType: file.mimetype.startsWith('image/') ? 'image' : file.mimetype === 'application/pdf' ? 'pdf' : 'document',
    fileData: file.buffer.toString('base64'),
    mimeType: file.mimetype,
    fileName: file.originalname,
    fileSize: file.size
});

// @desc    Upload a resource (teacher or student)
// @route   POST /api/resources/:courseId
const uploadResource = asyncHandler(async (req, res) => {
    const { courseId } = req.params;
    const { title, description, url } = req.body;
    const linkFields = buildLinkFields(req.body);

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    // Determine role
    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || (teacherRecord && (teacherRecord.permissions.manage_content || teacherRecord.permissions.full_access));

    if (!isTeacher) {
        // Check if student & allowed
        const enrolled = await Progress.findOne({ student: req.user.id, course: courseId });
        if (!enrolled) {
            res.status(403);
            throw new Error('Not enrolled in this course');
        }
        if (!course.allowStudentUploads) {
            res.status(403);
            throw new Error('Student uploads are not enabled for this course');
        }
    }

    const uploaderRole = isTeacher ? 'teacher' : 'student';

    // Handle link-type resource
    if (url) {
        const resource = await Resource.create({
            course: courseId,
            uploadedBy: req.user.id,
            title: title || 'Shared Link',
            description: description || '',
            fileType: 'link',
            url,
            uploaderRole,
            ...linkFields
        });

        await resource.populate('uploadedBy', 'name email');
        return res.status(201).json(resource);
    }

    // Handle file upload
    if (!req.file) {
        res.status(400);
        throw new Error('Please upload a file or provide a URL');
    }

    const resource = await Resource.create({
        course: courseId,
        uploadedBy: req.user.id,
        title: title || req.file.originalname,
        description: description || '',
        ...buildFileFields(req.file),
        uploaderRole,
        ...linkFields
    });

    // Don't send fileData back in creation response
    const response = resource.toObject();
    delete response.fileData;
    await Resource.populate(response, { path: 'uploadedBy', select: 'name email' });

    res.status(201).json(response);
});

// @desc    Get all resources for a course
// @route   GET /api/resources/:courseId
const getResources = asyncHandler(async (req, res) => {
    const { courseId } = req.params;

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    // Verify access: teacher or enrolled student
    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || !!teacherRecord;

    if (!isTeacher) {
        const enrolled = await Progress.findOne({ student: req.user.id, course: courseId });
        if (!enrolled) {
            res.status(403);
            throw new Error('Not enrolled in this course');
        }
    }

    const resources = await Resource.find({ course: courseId })
        .select('-fileData')
        .populate('uploadedBy', 'name email')
        .sort({ createdAt: -1 });

    res.json({
        resources,
        allowStudentUploads: course.allowStudentUploads,
        isTeacher
    });
});

// @desc    Download/get a resource file
// @route   GET /api/resources/:courseId/:resourceId/download
const downloadResource = asyncHandler(async (req, res) => {
    const { courseId, resourceId } = req.params;

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    // Verify access
    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || !!teacherRecord;

    if (!isTeacher) {
        const enrolled = await Progress.findOne({ student: req.user.id, course: courseId });
        if (!enrolled) {
            res.status(403);
            throw new Error('Not enrolled in this course');
        }
    }

    const resource = await Resource.findById(resourceId);
    if (!resource || resource.course.toString() !== courseId) {
        res.status(404);
        throw new Error('Resource not found');
    }

    if (!resource.fileData) {
        res.status(400);
        throw new Error('No file data available');
    }

    const buffer = Buffer.from(resource.fileData, 'base64');
    res.set({
        'Content-Type': resource.mimeType,
        'Content-Disposition': `attachment; filename="${resource.fileName}"`,
        'Content-Length': buffer.length
    });
    res.send(buffer);
});

// @desc    Delete a resource
// @route   DELETE /api/resources/:courseId/:resourceId
const deleteResource = asyncHandler(async (req, res) => {
    const { courseId, resourceId } = req.params;

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    const resource = await Resource.findById(resourceId);
    if (!resource || resource.course.toString() !== courseId) {
        res.status(404);
        throw new Error('Resource not found');
    }

    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || (teacherRecord && (teacherRecord.permissions.manage_content || teacherRecord.permissions.full_access));

    // Teachers can delete any resource, students can only delete their own
    if (!isTeacher && resource.uploadedBy.toString() !== req.user.id) {
        res.status(403);
        throw new Error('Not authorized to delete this resource');
    }

    await resource.deleteOne();
    res.json({ message: 'Resource deleted' });
});

// @desc    Toggle allowStudentUploads for a course
// @route   PUT /api/resources/:courseId/toggle-student-uploads
const toggleStudentUploads = asyncHandler(async (req, res) => {
    // req.course is attached by verifyCourseContentPermission middleware
    const course = req.course || await Course.findById(req.params.courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    course.allowStudentUploads = !course.allowStudentUploads;
    await course.save();

    res.json({ allowStudentUploads: course.allowStudentUploads });
});

// @desc    Get resources linked to a specific lecture
// @route   GET /api/resources/:courseId/lecture/:lectureId
const getResourcesByLecture = asyncHandler(async (req, res) => {
    const { courseId, lectureId } = req.params;

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    // Verify access: teacher or enrolled student
    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || !!teacherRecord;

    if (!isTeacher) {
        const enrolled = await Progress.findOne({ student: req.user.id, course: courseId });
        if (!enrolled) {
            res.status(403);
            throw new Error('Not enrolled in this course');
        }
    }

    // Lecture's own resources, then its section's, then course-wide (null = saved before linking existed)
    const section = course.sections.find((s) => s.lectures.some((l) => l.toString() === lectureId));
    const linked = [{ linkedType: 'lecture', lectureId }, { linkedType: { $in: ['course', null] } }];
    if (section) linked.push({ linkedType: 'section', sectionId: section._id.toString() });

    const resources = await Resource.find({ course: courseId, $or: linked })
        .select('-fileData')
        .populate('uploadedBy', 'name email')
        .sort({ createdAt: -1 });

    const order = { lecture: 0, section: 1 };
    resources.sort((a, b) => (order[a.linkedType] ?? 2) - (order[b.linkedType] ?? 2));

    res.json({ resources });
});

// @desc    Get resource counts mapped by lectureId for a whole course
// @route   GET /api/resources/:courseId/counts
const getCourseResourceCounts = asyncHandler(async (req, res) => {
    const { courseId } = req.params;

    const course = await Course.findById(courseId).select('sections');
    const countsResult = await Resource.aggregate([
        { $match: { course: new mongoose.Types.ObjectId(courseId), linkedType: { $in: ['lecture', 'section'] } } },
        { $group: { _id: { type: '$linkedType', lectureId: '$lectureId', sectionId: '$sectionId' }, count: { $sum: 1 } } }
    ]);

    // { "lectureId1": 2, ... }; section resources count toward every lecture in that section
    const countsMap = {};
    const sectionCounts = {};
    const add = (map, key, n) => { map[key] = (map[key] || 0) + n; };
    countsResult.forEach(({ _id, count }) => {
        if (_id.type === 'lecture' && _id.lectureId) add(countsMap, _id.lectureId.toString(), count);
        if (_id.type === 'section' && _id.sectionId) add(sectionCounts, _id.sectionId, count);
    });
    course?.sections.forEach((s) => {
        const n = sectionCounts[s._id.toString()];
        if (n) s.lectures.forEach((l) => add(countsMap, l.toString(), n));
    });

    res.json({ counts: countsMap });
});

// @desc    Update a resource (title, description)
// @route   PUT /api/resources/:courseId/:resourceId
const updateResource = asyncHandler(async (req, res) => {
    const { courseId, resourceId } = req.params;
    const { title, description, url, linkedType } = req.body;

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    const resource = await Resource.findById(resourceId);
    if (!resource || resource.course.toString() !== courseId) {
        res.status(404);
        throw new Error('Resource not found');
    }

    // Verify access: teacher or uploader
    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || !!teacherRecord;
    const isUploader = resource.uploadedBy.toString() === req.user.id;

    if (!isTeacher && !isUploader) {
        res.status(403);
        throw new Error('Not authorized to edit this resource');
    }

    resource.title = title || resource.title;
    resource.description = description !== undefined ? description : resource.description;

    // Links can change URL, files can be replaced; the type (link vs file) stays
    if (resource.fileType === 'link' && url) resource.url = url;
    if (resource.fileType !== 'link' && req.file) Object.assign(resource, buildFileFields(req.file));
    if (linkedType) Object.assign(resource, buildLinkFields(req.body));

    await resource.save();

    // Populate uploadedBy so frontend can maintain the state properly; never send file bytes back
    await resource.populate('uploadedBy', 'name email');
    const response = resource.toObject();
    delete response.fileData;

    res.json({ resource: response, message: 'Resource updated successfully' });
});

// @desc    View a resource file inline (for in-app viewing)
// @route   GET /api/resources/:courseId/:resourceId/view
const viewResource = asyncHandler(async (req, res) => {
    const { courseId, resourceId } = req.params;

    const course = await Course.findById(courseId);
    if (!course) {
        res.status(404);
        throw new Error('Course not found');
    }

    // Verify access
    const isOwner = course.user.toString() === req.user.id;
    const teacherRecord = await CourseTeacher.findOne({ course: courseId, teacher: req.user.id });
    const isTeacher = isOwner || !!teacherRecord;

    if (!isTeacher) {
        const enrolled = await Progress.findOne({ student: req.user.id, course: courseId });
        if (!enrolled) {
            res.status(403);
            throw new Error('Not enrolled in this course');
        }
    }

    const resource = await Resource.findById(resourceId);
    if (!resource || resource.course.toString() !== courseId) {
        res.status(404);
        throw new Error('Resource not found');
    }

    if (!resource.fileData) {
        res.status(400);
        throw new Error('No file data available');
    }

    const buffer = Buffer.from(resource.fileData, 'base64');
    res.set({
        'Content-Type': resource.mimeType,
        'Content-Disposition': `inline; filename="${resource.fileName}"`,
        'Content-Length': buffer.length
    });
    res.send(buffer);
});

module.exports = {
    uploadResource,
    getResources,
    downloadResource,
    viewResource,
    updateResource,
    deleteResource,
    toggleStudentUploads,
    getResourcesByLecture,
    getCourseResourceCounts
};
