export const RESOURCE_CATEGORIES = [
  'Lecture Notes',
  'Lab Reports',
  'Assignments',
  'Reference Materials',
  'Question Papers',
  'Other Resources',
] as const;

export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png'] as const;
export const ACADEMIC_FILE_MIME_TYPES = ['application/pdf', ...IMAGE_MIME_TYPES] as const;