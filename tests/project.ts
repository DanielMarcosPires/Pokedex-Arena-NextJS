import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

// Load the same scene and message handlers as Next, including project aliases.
export const jiti = createJiti(import.meta.url, {
    alias: { "@": fileURLToPath(new URL("../", import.meta.url)) },
    tryNative: false,
    jsx: { runtime: "automatic" },
});
