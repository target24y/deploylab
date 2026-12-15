// Small, self-contained "coming soon" card shown on the dashboard.
// DeployLab has no dependency on this project: it is plain text configuration.
// To add an official link later, set `url` below (https://...). While it is null, NO link is rendered.
export const FEATURED = {
  name: 'Happin Day',
  status: 'Coming Soon',
  text: 'A new digital community is on the way. Connect, discover opportunities and explore more.',
  note: 'More information will be available when Happin Day officially launches.',
  url: null,
  linkLabel: 'Learn more'
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function featuredHtml(f = FEATURED) {
  const link = f.url && /^https:\/\//.test(f.url) ? `<p class="fx-link"><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.linkLabel)} ↗</a></p>` : '';
  return `<aside class="featured" aria-labelledby="fx-t"><div class="fx-head"><h2 id="fx-t">${esc(f.name)}</h2><span class="fx-badge">${esc(f.status)}</span></div><p>${esc(f.text)}</p><p class="fx-note">${esc(f.note)}</p>${link}</aside>`;
}
