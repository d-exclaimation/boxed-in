export type Child = Node | string | null | false | undefined;
/* A name nobody else has. The browser's own way of making one isn't there when the page comes from another computer. */
export const unique = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (one) => one.toString(16).padStart(2, "0")).join("");
/* An element, what it has and what's in it. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style">> & { class?: string } = {}, ...children: Child[]) {
  const node = document.createElement(tag), { class: name, ...rest } = props as { class?: string };
  if (name) node.className = name;
  Object.assign(node, rest);
  node.append(...children.filter((one): one is Node | string => !!one));
  return node;
}
