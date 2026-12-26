// Put pictures in the src/photos folder. No need to edit this file.
// The one named "profile" (for example profile.jpg) goes in the top left corner.
// All the others appear in the Gallery, sorted by file name.
const files = import.meta.glob("./photos/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}", { eager: true, query: "?url", import: "default" });
const entries = Object.entries(files).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
const isProfile = ([path]) => /\/profile\.[a-z]+$/i.test(path);

export const PROFILE = entries.find(isProfile)?.[1] || "";
export const GALLERY = entries.filter(e => !isProfile(e)).map(([, url]) => url);