/** Textarea that grows with its content (CSS field-sizing, with a row fallback). */
export default function AutoTextarea({ className = '', value, ...props }) {
  const rows = Math.max(1, value.split('\n').reduce((n, line) => n + Math.ceil((line.length || 1) / 62), 0));
  return <textarea rows={rows} value={value} className={`field field-sizing-content resize-y ${className}`} {...props} />;
}
