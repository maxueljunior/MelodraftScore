// The page's own files, put in the Worker as text by build.mjs.
declare module 'page:style' {
  const text: string;
  export default text;
}
declare module 'page:script' {
  const text: string;
  export default text;
}
