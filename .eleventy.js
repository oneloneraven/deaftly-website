import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import footnotes from "markdown-it-footnote";

/** @type {Map<string, string>} */
const hashes = new Map();

/**
 * The path with a short hash of the file's contents, so long-lived caches never serve a stale copy.
 * @param {string} path
 */
function assetUrl(path) {
  if (!hashes.has(path))
    hashes.set(
      path,
      createHash("sha256")
        .update(readFileSync(`static${path}`))
        .digest("hex")
        .slice(0, 10),
    );
  return `${path}?v=${hashes.get(path)}`;
}

/**
 * Footnotes whose links and section are named for screen readers.
 * @param {import("markdown-it").default} markdown
 */
function accessibleFootnotes(markdown) {
  markdown.use(footnotes);
  const { rules } = markdown.renderer;
  const { footnote_caption: caption, footnote_anchor: backLink } = rules;
  rules.footnote_caption = (...args) => `<span class="visually-hidden">Footnote </span>${caption?.(...args)}`;
  rules.footnote_anchor = (...args) => `${backLink?.(...args)}`.replace("<a ", '<a aria-label="Back to text" ');
  rules.footnote_block_open = () => '<section class="footnotes" aria-label="Footnotes">\n<ol>\n';
}

/** @param {import("@11ty/eleventy").UserConfig} config */
export default function (config) {
  config.addPassthroughCopy({ static: "/" });
  config.addFilter("asset", assetUrl);
  config.amendLibrary("md", accessibleFootnotes);
  config.addShortcode(
    "darkScreenshot",
    (/** @type {string} */ name) =>
      `<source srcset="${assetUrl(`/screenshots/${name}-dark.webp`)}" media="(prefers-color-scheme: dark)">`,
  );
  config.addFilter("appData", (/** @type {{ version: string, downloadPath: string, publishedAt: string }} */ release) =>
    JSON.stringify({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Deaftly",
      description:
        "Helps deaf people talk with people who can hear: show a message in big, clear text, use ready-made templates, or chat face to face on one phone.",
      url: "https://deaftly.com/",
      downloadUrl: `https://deaftly.com${release.downloadPath}`,
      operatingSystem: "Android 8.0+",
      applicationCategory: "CommunicationApplication",
      softwareVersion: release.version,
      datePublished: release.publishedAt.slice(0, 10),
      inLanguage: "en-GB",
    }).replaceAll("<", "\\u003c"),
  );
  config.addFilter("isoDate", (/** @type {string} */ value) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(value)),
  );
  config.addFilter("longDate", (/** @type {string} */ value) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/London",
    }).format(new Date(value)),
  );
  config.addFilter("helpIndex", (/** @type {Array<{ title: string, url: string, plain: string }>} */ pages) =>
    JSON.stringify(pages.map(({ title, url, plain }) => ({ title, url, text: plain }))),
  );
  return {
    dir: { input: "views", output: "dist", includes: "_includes", data: "_data" },
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
}
