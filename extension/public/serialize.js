async function getSimpleHTML() {
  const SKIP_TAGS = new Set([
    'SCRIPT',
    'STYLE',
    'HEAD',
    'NOSCRIPT',
    'TEMPLATE',
    'SVG',
    'CANVAS',
    'AUDIO',
    'VIDEO',
    'OBJECT',
    'EMBED',
  ]);
  const VOID_TAGS = new Set(['AREA', 'BR', 'COL', 'HR', 'IMG', 'INPUT', 'WBR']);
  const UNWRAP_TAGS = new Set(['DIV', 'SPAN']);
  const BOOLEAN_ATTRS = new Set(['disabled', 'checked', 'selected']);
  const IGNORE_ROLES = new Set(['presentation', 'none', 'generic']);
  const MAX_ATTR_LENGTH = 200;

  const KEEP_ATTRS = new Set([
    'id',
    // "class",
    'role',
    'type',
    'name',
    'href',
    'src',
    'alt',
    'placeholder',
    'aria-label',
    'data-testid',
    'disabled',
    'checked',
    'selected',
    'value',
  ]);

  const serialize = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent.trim();
      return text ? (node.textContent !== text ? ` ${text} ` : text) : '';
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    if (node.inert || node.hasAttribute?.('inert')) return '';
    if (node.hidden || node.hasAttribute?.('hidden')) return '';
    if (node.getAttribute?.('aria-hidden') === 'true') return '';

    const tag = node.tagName;
    if (SKIP_TAGS.has(tag)) return '';
    if (tag === 'IMG' && !node.alt?.trim() && !node.getAttribute('aria-label')?.trim()) return '';

    if (tag === 'SLOT') {
      const assigned = node.assignedNodes({ flatten: true });
      return (assigned.length ? assigned : [...node.childNodes]).map(serialize).join('');
    }

    if (
      node.checkVisibility &&
      !node.checkVisibility({ checkVisibilityCSS: true }) &&
      (node.ownerDocument?.defaultView ?? window).getComputedStyle?.(node)?.display !== 'contents'
    ) {
      return '';
    }

    let childrenContent = '';
    let serializedChildren = [];
    if (tag === 'TEXTAREA') {
      childrenContent = node.value?.trim() || '';
    } else {
      let children;
      if (tag === 'IFRAME') {
        try {
          children = node.contentDocument?.body?.childNodes ?? [];
        } catch {
          children = [];
        }
      } else {
        children = (node.shadowRoot ?? node).childNodes;
      }
      serializedChildren = [...children].map(serialize).filter(Boolean);
      childrenContent = serializedChildren.join('');
    }
    if (
      !VOID_TAGS.has(tag) &&
      !childrenContent &&
      tag !== 'TEXTAREA' &&
      !(tag === 'IFRAME' && node.src) &&
      !node.getAttribute('aria-label')?.trim()
    ) {
      return '';
    }

    const isCheckableInput = tag === 'INPUT' && (node.type === 'checkbox' || node.type === 'radio');
    const isTextInput = tag === 'INPUT' && !isCheckableInput && node.type !== 'password';

    const attrList = [...node.attributes]
      .filter((attr) => {
        if (!KEEP_ATTRS.has(attr.name)) return false;
        if (tag === 'INPUT' && attr.name === 'value' && (isTextInput || node.type === 'password')) return false;
        if (isCheckableInput && attr.name === 'checked') return false;
        if (tag === 'OPTION' && attr.name === 'selected') return false;
        const val = attr.value.trim();
        if (BOOLEAN_ATTRS.has(attr.name)) return true;
        if (!val || val.startsWith('data:')) return false;
        if (attr.name === 'role' && IGNORE_ROLES.has(val.toLowerCase())) return false;
        if (attr.name === 'href' && (val === '#' || val.startsWith('javascript:'))) return false;
        return true;
      })
      .map((attr) => {
        if (BOOLEAN_ATTRS.has(attr.name)) return attr.name;
        let val = attr.value.trim();
        if (val.length > MAX_ATTR_LENGTH) {
          val = `${val.slice(0, MAX_ATTR_LENGTH)}...`;
        }
        return `${attr.name}="${val.replace(/"/g, '&quot;')}"`;
      });
    if (isTextInput && node.value) {
      let val = node.value.trim();
      if (val) {
        if (val.length > MAX_ATTR_LENGTH) val = `${val.slice(0, MAX_ATTR_LENGTH)}...`;
        attrList.push(`value="${val.replace(/"/g, '&quot;')}"`);
      }
    }
    if (isCheckableInput && node.checked) {
      attrList.push('checked');
    }
    if (tag === 'OPTION' && node.selected) {
      attrList.push('selected');
    }
    const attrs = attrList.join(' ');
    const openTag = `<${tag.toLowerCase()}${attrs ? ` ${attrs}` : ''}>`;

    if (VOID_TAGS.has(tag)) return openTag;

    if (
      UNWRAP_TAGS.has(tag) &&
      !attrs &&
      serializedChildren.length === 1 &&
      (tag === 'SPAN' || serializedChildren[0].startsWith('<'))
    ) {
      return childrenContent;
    }
    return `${openTag}${childrenContent}</${tag.toLowerCase()}>`;
  };

  const restore = await window.browserAgentReadTabContentHack?.();
  const result = serialize(document.body);
  restore?.();
  return result;
}

getSimpleHTML();
