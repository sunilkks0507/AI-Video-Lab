// Spots wording that may involve a real person, voice, brand or song. It is a reminder, not legal advice.
const HINTS = [
  { kind: 'person', re: /\b(?:celebrity|president|prime minister|famous (?:actor|actress|singer|person)|looks? (?:exactly )?like [A-Z]\w+|my (?:friend|boss|wife|husband|son|daughter|mother|father|mom|mum|dad|colleague|neighbou?r))\b/ },
  { kind: 'voice', re: /\b(?:voice of|sounds? like [A-Z]\w+|in [A-Z]\w+'s voice|clone\w* (?:the |my |a )?voice|voice clone)\b/ },
  { kind: 'brand', re: /\b(?:nike|adidas|apple|iphone|coca[- ]cola|pepsi|disney|pixar|marvel|star wars|pok[eé]mon|harry potter|mickey|batman|superman|spider-?man|barbie|lego|ghibli|tesla|ferrari|mcdonald'?s|starbucks|netflix|logo of|soundtrack from|theme song)\b/i },
];
export const RIGHTS = [
  { kind: 'person', label: 'A real person', ask: 'They agreed to be shown in this video and know how it will be used.' },
  { kind: 'voice', label: 'A real voice', ask: 'The speaker agreed to this use of their voice.' },
  { kind: 'brand', label: 'A brand, character, song or someone else\'s footage', ask: 'I own it or have permission to use it.' },
];
export const hintsIn = (text) => HINTS.filter((h) => h.re.test(text)).map((h) => h.kind);
