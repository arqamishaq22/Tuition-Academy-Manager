import { z } from "zod";

export const idParamSchema = z.object({
  params: z.object({
    id: z.coerce.number().int().positive("ID must be a positive integer"),
  }),
});

export const studentIdParamSchema = z.object({
  params: z.object({
    studentId: z.coerce.number().int().positive("Student ID must be a positive integer"),
  }),
});

export const classIdParamSchema = z.object({
  params: z.object({
    classId: z.coerce.number().int().positive("Class ID must be a positive integer"),
  }),
});

export const classSubjectParamSchema = z.object({
  params: z.object({
    id: z.coerce.number().int().positive("Class ID must be a positive integer"),
    subjectId: z.coerce.number().int().positive("Subject ID must be a positive integer"),
  }),
});

export default {
  idParamSchema,
  studentIdParamSchema,
  classIdParamSchema,
  classSubjectParamSchema,
};

