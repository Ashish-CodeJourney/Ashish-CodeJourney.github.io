import data from '../content/site.json';

export const SITE = {
  title: data.title,
  description: data.description,
  author: data.author,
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

export const RESUMES = [
  { title: 'Software Engineer', href: '/resume/software-engineer', pdf: '/Ashish_Vaghela_Software_Engineer.pdf' },
  { title: 'Developer Advocate', href: '/resume/developer-advocate', pdf: '/Ashish_Vaghela_Developer_Advocate.pdf' },
] as const;
