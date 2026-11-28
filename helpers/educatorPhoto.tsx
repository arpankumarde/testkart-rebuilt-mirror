/**
 * A teacher avatar URL sized for a large photo tile. Google sign-in avatars
 * arrive as 96px images (".../photo=s96-c"); the same URL serves any size, so
 * ask for one big enough for a card cover. Every other URL is returned as is.
 */
export function educatorPhotoUrl(url: string, size = 480): string {
  if (!url.includes("googleusercontent.com")) return url;
  if (/=s\d+(-[a-z]+)*$/.test(url)) return url.replace(/=s\d+((-[a-z]+)*)$/, `=s${size}$1`);
  if (/=[a-z0-9-]+$/i.test(url)) return url;
  return `${url}=s${size}-c`;
}
