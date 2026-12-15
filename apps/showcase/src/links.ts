/** The Studio is published under studio/ beside this app; a local server has only this app. */
export const studioUrl = () => (location.protocol === "https:" ? new URL("studio/", location.href.split("#")[0]).href : "https://kesh3805.github.io/parergon/studio/");
