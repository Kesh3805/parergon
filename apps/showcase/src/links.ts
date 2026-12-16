/** The Studio and the docs are published beside this app; a local server has only this app. */
const beside = (name: string) => (location.protocol === "https:" ? new URL(`../${name}/`, location.href.split("#")[0]).href : `https://kesh3805.github.io/parergon/${name}/`);
export const studioUrl = () => beside("studio");
export const docsUrl = () => beside("docs");
