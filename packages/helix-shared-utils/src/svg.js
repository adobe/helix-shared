/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */
import { SaxesParser } from 'saxes';

/**
 * Error codes of `SVGValidationError`.
 */
export const SVG_ERROR_CODES = Object.freeze({
  PARSING_FAILED: 'SVG_PARSING_FAILED',
  ROOT_ITEM_MISSING: 'SVG_ROOT_ITEM_MISSING',
  SCRIPTING_DETECTED: 'SVG_SCRIPTING_DETECTED',
});

/**
 * Thrown by `validateSVG()` when an SVG is unparsable, has no `<svg>` root element or contains
 * scripting. `code` is one of `SVG_ERROR_CODES` and, for scripting, `path` holds the location of
 * the offending element or declaration.
 */
export class SVGValidationError extends Error {
  /**
   * @param {string} message error message
   * @param {object} opts options
   * @param {string} opts.code error code, see `SVG_ERROR_CODES`
   * @param {string} [opts.path] location of the scripting
   * @param {Error} [opts.cause] underlying error
   */
  constructor(message, { code, path, cause }) {
    super(message, { cause });
    this.name = 'SVGValidationError';
    this.code = code;
    this.path = path;
  }
}

/**
 * Checks whether an element's attributes contain an `on*` event handler or a
 * `javascript:` URL (e.g. `<a href="javascript:...">` or `<animate values="javascript:...">`).
 * Browsers ignore ASCII whitespace and control characters inside URL schemes, so they
 * are stripped before checking.
 *
 * @param {object} attrs the element's attributes
 * @returns {boolean} true if a scripting attribute was found
 */
function hasScriptingAttribute(attrs) {
  return Object.entries(attrs).some(([name, value]) => name.toLowerCase().startsWith('on')
    // eslint-disable-next-line no-control-regex, no-script-url
    || String(value).replace(/[\u0000-\u0020]/g, '').toLowerCase().includes('javascript:'));
}

/**
 * A safe entity declaration: an internal general entity whose value contains no markup (`<`),
 * no character or entity references (`&`, character references are expanded when the entity
 * is declared) and no parameter entity references (`%`). This keeps the entity declarations
 * of e.g. Adobe Illustrator exports (`<!ENTITY ns_extend "http://ns.adobe.com/...">`) working.
 * Only XML whitespace (`[ \t\r\n]`) is allowed as separator, as `\s` would also match e.g.
 * non-breaking spaces, which are not separators in XML.
 */
const SAFE_ENTITY = /^<!ENTITY[ \t\r\n]+([^ \t\r\n%"'<>]+)[ \t\r\n]+(?:"([^"<&%]*)"|'([^'<&%]*)')[ \t\r\n]*>/;

/**
 * The XHTML namespace. Elements in this namespace are rendered as HTML, e.g. an
 * `<h:iframe srcdoc>` directly inside the SVG.
 */
const XHTML_NS = 'http://www.w3.org/1999/xhtml';

/**
 * Browsers process the markup declarations in the internal DTD subset of an SVG document, but
 * the parser does not. So an entity could smuggle a `<script>` and an `<!ATTLIST>` could add a
 * default `onload` attribute past the element checks. Only safe entity declarations are
 * allowed, any other declaration (e.g. `<!ATTLIST>`, parameter or external entities or values
 * with markup or references) is considered unsafe.
 *
 * @param {string} text the SVG file contents
 * @returns {{unsafe: string|null, entities: Map<string, string>}} the location of the first
 * unsafe declaration or null, and the values of the declared entities
 */
function parseDeclarations(text) {
  const entities = new Map();
  for (const { 0: decl, index } of text.matchAll(/<!(?:ENTITY|ATTLIST|ELEMENT|NOTATION)[^>]*/gi)) {
    const match = SAFE_ENTITY.exec(text.slice(index));
    if (!match) {
      return { unsafe: `<${decl.slice(1, 64).trim()}>`, entities };
    }
    const [, name, double, single] = match;
    entities.set(name, double ?? single);
  }
  return { unsafe: null, entities };
}

/**
 * Checks whether an element's attributes declare the XHTML namespace.
 *
 * @param {object} attrs the element's attributes
 * @returns {boolean} true if the XHTML namespace is declared
 */
function declaresXhtmlNamespace(attrs) {
  return Object.entries(attrs).some(([name, value]) => /^xmlns(?::|$)/i.test(name)
    && value.trim().toLowerCase() === XHTML_NS);
}

/**
 * Returns the local name of a (possibly prefixed) tag name, e.g. `script` for `s:script`.
 *
 * @param {string} name the tag name
 * @returns {string} the local name
 */
const localName = (name) => name.slice(name.lastIndexOf(':') + 1);

/**
 * Parses the SVG and returns the location of the first `<script>` element, `<foreignObject>`
 * element (which can embed arbitrary HTML, e.g. an `<iframe srcdoc>`), XHTML namespace
 * declaration, `on*` event-handler attribute or `javascript:` URL found. Tag names are
 * lowercased and elements are matched by their local name, so that namespace prefixes
 * (e.g. `<s:script>`) can't be used to bypass the check.
 *
 * @param {string} text the SVG file contents
 * @param {Map<string, string>} entities the declared entities, see `parseDeclarations()`,
 * they are expanded by the parser
 * @returns {{root: string|undefined, found: string|null}} the lowercased name of the root
 * element and the location of the first scripting found or null
 * @throws {Error} if the SVG is not well-formed XML
 */
function parse(text, entities) {
  const parser = new SaxesParser();
  Object.assign(parser.ENTITIES, Object.fromEntries(entities));
  parser.on('error', (e) => {
    // allow undeclared entity references, e.g. '&ns_extend;', they are left as is
    if (!/undefined entity/.test(e.message)) {
      throw e;
    }
  });

  // each stack entry holds the path of an open element and its child counts by tag name
  const stack = [];
  let root;
  let found = null;
  parser.on('opentag', ({ name, attributes }) => {
    const tagName = name.toLowerCase();
    let path = `/${tagName}`;
    const parent = stack[stack.length - 1];
    if (parent) {
      const index = parent.counts.get(tagName) ?? 0;
      parent.counts.set(tagName, index + 1);
      path = `${parent.path}${path}[${index}]`;
    } else {
      root = tagName;
    }
    stack.push({ path, counts: new Map() });
    if (found) {
      return;
    }
    if (localName(tagName) === 'script') {
      found = parent?.path ?? path;
    } else if (localName(tagName) === 'foreignobject'
      || declaresXhtmlNamespace(attributes)
      || hasScriptingAttribute(attributes)) {
      found = path;
    }
  });
  parser.on('closetag', () => stack.pop());

  parser.write(text).close();
  return { root, found };
}

/**
 * Validates that an SVG is safe to be served from the same origin as the site: rejects it if
 * it isn't parsable XML, doesn't have an `<svg>` root element, or contains an unsafe DTD
 * declaration, a `<script>` or `<foreignObject>` element, an XHTML namespace declaration, an
 * `on*` event-handler attribute or a `javascript:` URL anywhere in the tree.
 *
 * Size limits are not checked, they are up to the caller.
 *
 * @param {string|Buffer} svg the SVG file contents
 * @returns {Promise<void>} if the SVG is valid
 * @throws {SVGValidationError} if the SVG fails any of the checks above
 */
export async function validateSVG(svg) {
  const text = String(svg);
  const { unsafe, entities } = parseDeclarations(text);
  if (unsafe) {
    throw new SVGValidationError(`Script or event handler detected in SVG at: ${unsafe}`, {
      code: SVG_ERROR_CODES.SCRIPTING_DETECTED,
      path: unsafe,
    });
  }

  let root;
  let found;
  try {
    ({ root, found } = parse(text, entities));
  } catch (cause) {
    if (/must contain a root element/.test(cause.message)) {
      throw new SVGValidationError('Expected XML content with an SVG root item', {
        code: SVG_ERROR_CODES.ROOT_ITEM_MISSING,
      });
    }
    throw new SVGValidationError('Unable to parse SVG XML', {
      code: SVG_ERROR_CODES.PARSING_FAILED,
      cause,
    });
  }
  if (root !== 'svg') {
    throw new SVGValidationError('Expected XML content with an SVG root item', {
      code: SVG_ERROR_CODES.ROOT_ITEM_MISSING,
    });
  }
  if (found) {
    throw new SVGValidationError(`Script or event handler detected in SVG at: ${found}`, {
      code: SVG_ERROR_CODES.SCRIPTING_DETECTED,
      path: found,
    });
  }
}
