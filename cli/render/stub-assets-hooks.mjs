export async function load(url, context, next) {
  if (/\.(css|png|svg|jpg|webp)(\?.*)?$/.test(url)) return { format: 'module', source: 'export default "";', shortCircuit: true };
  return next(url, context);
}
