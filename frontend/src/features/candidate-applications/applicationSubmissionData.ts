export const isPdfFile = (file: Pick<File, "type" | "name">) =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export const formatFileSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const isJobAcceptingApplications = (status?: string) => status === "OPEN";
