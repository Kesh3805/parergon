/** As small as a chat app that shows such pages can be: the official bridge, and a frame that may load nothing. */
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
window.told = [];
window.open_ = async ({ html, input, result, question, dark, bare }) => {
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  document.querySelector(".me").textContent = question;
  const frame = document.querySelector("iframe");
  const bridge = new AppBridge(null, { name: "A chat app", version: "1" }, { serverTools: {}, updateModelContext: { text: {} } }, { hostContext: { theme: dark ? "dark" : "light", displayMode: "inline", containerDimensions: { maxHeight: 6000 } } });
  bridge.onsizechange = ({ height }) => { if (height) frame.style.height = `${height}px`; };
  bridge.onupdatemodelcontext = async (p) => { window.told.push(p.content[0].text); return {}; };
  bridge.oncalltool = (params) => window.callTool(params);
  const ready = new Promise((r) => { bridge.oninitialized = r; });
  await bridge.connect(new PostMessageTransport(frame.contentWindow, frame.contentWindow));
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:">`;
  frame.srcdoc = html.replace("<head>", () => `<head>${csp}`);
  await ready;
  await bridge.sendToolInput({ arguments: input });
  await bridge.sendToolResult(bare ? { content: result.content } : result);
};
window.ready = true;
