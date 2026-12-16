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
import xml2js from 'xml2js';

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
 * @param {object} attrs the xml2js attributes object (`node.$`)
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
 * xml2js does not. So an entity could smuggle a `<script>` and an `<!ATTLIST>` could add a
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
 * Checks whether an element's attributes declare the XHTML namespace. Entity references in
 * the namespace name are expanded with the declared entities, as xml2js leaves them as is.
 *
 * @param {object} attrs the xml2js attributes object (`node.$`)
 * @param {Map<string, string>} entities the declared entities
 * @returns {boolean} true if the XHTML namespace is declared
 */
function declaresXhtmlNamespace(attrs, entities) {
  return Object.entries(attrs).some(([name, value]) => /^xmlns(?::|$)/i.test(name)
    && String(value)
      .replace(/&([^;&]+);/g, (ref, entity) => entities.get(entity) ?? ref)
      .trim()
      .toLowerCase() === XHTML_NS);
}

/**
 * Returns the local name of a (possibly prefixed) tag name, e.g. `script` for `s:script`.
 *
 * @param {string} name the tag name
 * @returns {string} the local name
 */
const localName = (name) => name.slice(name.lastIndexOf(':') + 1);

/**
 * Recursively walks an xml2js-parsed SVG tree (`node.$` holds an element's XML attributes)
 * and returns the location of the first `<script>` element, `<foreignObject>` element
 * (which can embed arbitrary HTML, e.g. an `<iframe srcdoc>`), XHTML namespace declaration,
 * `on*` event-handler attribute or `javascript:` URL found. Tag names are expected to be
 * lowercased (`normalizeTags`). Elements are matched by their local name, so that namespace
 * prefixes (e.g. `<s:script>`) can't be used to bypass the check.
 *
 * @param {object} node the xml2js node
 * @param {Map<string, string>} entities the declared entities, see `parseDeclarations()`
 * @param {string} path the location of the node
 * @param {string} tagName the tag name of the node
 * @returns {string|null} the location of the scripting node or null
 */
function findScriptingPath(node, entities, path, tagName) {
  const { $: attrs = {} } = node;
  const names = Object.getOwnPropertyNames(node);
  if (localName(tagName) === 'foreignobject'
    || names.some((name) => localName(name) === 'script')
    || declaresXhtmlNamespace(attrs, entities)
    || hasScriptingAttribute(attrs)) {
    return path;
  }
  for (const name of names) {
    if (Array.isArray(node[name])) {
      for (const [index, child] of node[name].entries()) {
        const found = findScriptingPath(child, entities, `${path}/${name}[${index}]`, name);
        if (found) {
          return found;
        }
      }
    }
  }
  return null;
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

  let xml;
  try {
    xml = await xml2js.parseStringPromise(text, {
      strict: false, // allow escaped entity names, e.g. '&ns_extend;'
      normalizeTags: true, // lowercase all tag names
    });
  } catch (cause) {
    throw new SVGValidationError('Unable to parse SVG XML', {
      code: SVG_ERROR_CODES.PARSING_FAILED,
      cause,
    });
  }
  if (!xml?.svg) {
    throw new SVGValidationError('Expected XML content with an SVG root item', {
      code: SVG_ERROR_CODES.ROOT_ITEM_MISSING,
    });
  }
  const found = findScriptingPath(xml.svg, entities, '/svg', 'svg');
  if (found) {
    throw new SVGValidationError(`Script or event handler detected in SVG at: ${found}`, {
      code: SVG_ERROR_CODES.SCRIPTING_DETECTED,
      path: found,
    });
  }
}
