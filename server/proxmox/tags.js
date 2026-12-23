// Proxmox separates tags with semicolons and also accepts commas and spaces in older configurations.
export const readTags = (value) => [...new Set((value ?? '').split(/[;, ]+/).filter(Boolean))];
