import type {Place} from './research'

// The source documents an editorial, institutional or registered office.
// City centers come from Epicenters' GeoNames directory.
export const locations: Record<string, {place:Place, source:string}> = {
  'requesty.ai': {place: ["London","GB",51.5085,-0.1257], source:'https://www.requesty.ai/terms'},
  'openai.com': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://openai.com/policies/privacy-policy/'},
  'anthropic.com': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://www.anthropic.com/transparency/voluntary-commitments'},
  'eff.org': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://www.eff.org/about/contact'},
  'blog.cloudflare.com': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://www.cloudflare.com/about-overview/'},
  'blog.mozilla.org': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://www.mozilla.org/en-US/contact/spaces/'},
  'spectrum.ieee.org': {place: ["New York City","US",40.7143,-74.006], source:'https://spectrum.ieee.org/about'},
  'machinelearning.apple.com': {place: ["Cupertino","US",37.323,-122.0322], source:'https://www.apple.com/contact/'},
  'blog.google': {place: ["Mountain View","US",37.3861,-122.0838], source:'https://about.google/company-info/locations/'},
  'research.google': {place: ["Mountain View","US",37.3861,-122.0838], source:'https://about.google/company-info/locations/'},
  'deepsense.ai': {place: ["Warsaw","PL",52.2298,21.0118], source:'https://deepsense.ai/contact-us/'},
  'scmp.com': {place: ["Hong Kong","HK",22.2783,114.1747], source:'https://corp.scmp.com/contact-us/'},
  'blogs.microsoft.com': {place: ["Redmond","US",47.674,-122.1215], source:'https://news.microsoft.com/facts-about-microsoft/'},
  'economist.com': {place: ["London","GB",51.5085,-0.1257], source:'https://www.economistgroup.com/contact'},
  'nature.com': {place: ["London","GB",51.5085,-0.1257], source:'https://www.nature.com/nature/contact'},
  'deepmind.google': {place: ["London","GB",51.5085,-0.1257], source:'https://deepmind.google/blog/a-return-to-paris/'},
  'cohere.com': {place: ["Toronto","CA",43.7064,-79.3986], source:'https://cohere.com/dpa'},
  'stanforddaily.com': {place: ["Stanford","US",37.4241,-122.1661], source:'https://stanforddaily.com/contact-us/'},
  'hazyresearch.stanford.edu': {place: ["Stanford","US",37.4241,-122.1661], source:'https://www.stanford.edu/contact/'},
  'cerebras.ai': {place: ["Sunnyvale","US",37.3688,-122.0363], source:'https://www.cerebras.ai/contact'},
  'bair.berkeley.edu': {place: ["Berkeley","US",37.8716,-122.2728], source:'https://bair.berkeley.edu/'},
  'mistral.ai': {place: ["Paris","FR",48.8534,2.3488], source:'https://legal.mistral.ai/contact'},
  'claude.com': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://www.anthropic.com/transparency/voluntary-commitments'},
  'alignment.openai.com': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://openai.com/policies/privacy-policy/'},
  'institute.anthropic.com': {place: ["San Francisco","US",37.7749,-122.4194], source:'https://www.anthropic.com/transparency/voluntary-commitments'}
}
