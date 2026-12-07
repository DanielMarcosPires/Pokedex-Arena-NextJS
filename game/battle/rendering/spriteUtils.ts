export function toFrontSpriteUrl(url?: string): string {
    if (!url) return "";
    return url.replace("/back/", "/");
}
