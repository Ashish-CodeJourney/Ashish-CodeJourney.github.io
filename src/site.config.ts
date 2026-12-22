import data from '../content/site.json';

export const SITE = {
  title: data.title,
  description: data.description,
  author: data.author,
  headline: data.headline,
  tagline: data.tagline,
  summary: data.summary,
  intro: data.intro,
  bio: data.bio,
  about: data.about,
  footerPrompt: data.footerPrompt,
  email: data.email,
  location: data.location,
  availability: data.availability,
  speakingTopics: data.speakingTopics,
  url: new URL(import.meta.env.SITE).origin,
  socials: data.socials,
  source: data.source,
} as const;

type LinkIconName = 'website' | 'linkedin' | 'x' | 'instagram' | 'devto' | 'github';

// Configure the /links linktree page in content/site.json — add, remove, or reorder entries freely.
export const LINKS = data.links as ReadonlyArray<{
  label: string;
  username: string;
  url: string;
  icon: LinkIconName;
}>;

export const RESUMES = data.resumes.map(({ title, slug, file }) => ({ title, href: `/resume/${slug}`, pdf: `/${file}` }));
