import React, { useRef, useState } from 'react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { AlignLeft, AlignCenter, AlignRight, Trash2, WrapText } from 'lucide-react';
import { sanitizeHtmlUrl } from '../core/htmlSanitizer';
import { clampImageWidthPercent, readAltText } from '../core/imageAttrs';
import { IMAGE_ALIGNMENTS, type ImageAlignment } from '../extensions/imageBlock';
import { useOptionalI18n } from '../i18n/context';

const WIDTH_PRESETS = [25, 50, 75, 100];
const RESIZE_CORNERS = ['nw', 'ne', 'sw', 'se'] as const;

const ALIGN_ICONS: Record<ImageAlignment, React.ReactNode> = {
  left: <AlignLeft size={13} />,
  center: <AlignCenter size={13} />,
  right: <AlignRight size={13} />,
  inline: <WrapText size={13} />,
};

export const ImageBlockView: React.FC<NodeViewProps> = ({
  node,
  selected,
  updateAttributes,
  deleteNode,
  editor,
}) => {
  const i18n = useOptionalI18n();
  const src = typeof node.attrs.src === 'string' ? sanitizeHtmlUrl(node.attrs.src, true) : '';
  const alt = readAltText(node.attrs.alt);
  const width = clampImageWidthPercent(node.attrs.width ?? 75);
  const caption = typeof node.attrs.caption === 'string' ? node.attrs.caption : '';
  const align = (node.attrs.align as ImageAlignment) ?? 'center';
  const [editingMeta, setEditingMeta] = useState(false);
  const [draggingWidth, setDraggingWidth] = useState<number | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  const displayedWidth = draggingWidth ?? width;

  const startCornerResize = (
    corner: (typeof RESIZE_CORNERS)[number],
    event: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (!editor.isEditable) return;
    event.preventDefault();
    event.stopPropagation();

    const frame = frameRef.current;
    const container =
      frame?.closest<HTMLElement>('.ow-prose') ??
      frame?.parentElement ??
      null;
    const containerWidth = Math.max(120, container?.getBoundingClientRect().width ?? 640);
    const startX = event.clientX;
    const startWidthPct = width;
    const direction = corner === 'nw' || corner === 'sw' ? -1 : 1;
    let latestPct = startWidthPct;

    const handleMove = (moveEvent: PointerEvent) => {
      const deltaPx = (moveEvent.clientX - startX) * direction;
      // Centered block images scale symmetrically, so horizontal drag is doubled visually.
      const factor = align === 'center' ? 2 : 1;
      const deltaPct = ((deltaPx * factor) / containerWidth) * 100;
      latestPct = clampImageWidthPercent(Math.round(startWidthPct + deltaPct));
      setDraggingWidth(latestPct);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      setDraggingWidth(null);
      if (latestPct !== width) {
        updateAttributes({ width: latestPct });
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  return (
    <NodeViewWrapper className={`ow-image-block ${selected ? 'is-selected' : ''}`} data-ow-image="">
      <figure className="ow-image-figure" data-align={align}>
        <div
          ref={frameRef}
          className={`ow-image-frame${draggingWidth !== null ? ' is-resizing' : ''}`}
          style={{ width: `${displayedWidth}%` }}
        >
          {src ? (
            <img
              src={src}
              alt={alt}
              className="ow-image-img"
              draggable={false}
            />
          ) : (
            <div className="ow-image-placeholder" role="status">
              <span>
                {i18n
                  ? i18n.t('image.blockedPlaceholder')
                  : 'Image removed (unsupported or unsafe format)'}
              </span>
              {alt && <span className="ow-image-placeholder-alt">{alt}</span>}
            </div>
          )}
          {editor.isEditable &&
            RESIZE_CORNERS.map((corner) => (
              <button
                key={corner}
                type="button"
                className={`ow-image-handle is-${corner}`}
                data-corner={corner}
                aria-label={`Resize image (${corner})`}
                title={`Resize proportionally (${displayedWidth}%)`}
                onPointerDown={(e) => startCornerResize(corner, e)}
              />
            ))}
          {draggingWidth !== null && (
            <span className="ow-image-width-badge" aria-live="polite">
              {draggingWidth}%
            </span>
          )}
        </div>

        {(selected || editingMeta) && editor.isEditable && (
          <div className="ow-image-controls" contentEditable={false}>
            <div className="ow-image-width-group" role="group" aria-label="Image width">
              {WIDTH_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`ow-tool-btn ${width === preset ? 'is-active' : ''}`}
                  onClick={() => updateAttributes({ width: preset })}
                >
                  {preset}%
                </button>
              ))}
            </div>

            <div className="ow-image-width-group" role="group" aria-label="Image alignment">
              {IMAGE_ALIGNMENTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`ow-tool-btn ${align === value ? 'is-active' : ''}`}
                  onClick={() => updateAttributes({ align: value })}
                  title={`Align ${value}`}
                  aria-label={`Align ${value}`}
                  aria-pressed={align === value}
                >
                  {ALIGN_ICONS[value]}
                </button>
              ))}
            </div>

            <input
              type="text"
              className="ow-image-meta-input"
              placeholder="Alt text (accessibility)..."
              value={alt}
              onFocus={() => setEditingMeta(true)}
              onBlur={() => setEditingMeta(false)}
              onChange={(e) => updateAttributes({ alt: e.target.value })}
              aria-label="Image alt text"
            />

            <input
              type="text"
              className="ow-image-meta-input"
              placeholder="Caption (optional)..."
              value={caption}
              onFocus={() => setEditingMeta(true)}
              onBlur={() => setEditingMeta(false)}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
              aria-label="Image caption"
            />

            <button
              type="button"
              className="ow-tool-btn ow-btn-danger-subtle"
              onClick={deleteNode}
              title="Remove image"
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}

        {/* The alt text belongs to the accessibility tree, not into the page:
            it is only printed when a caption was actually written. */}
        {caption && (
          <figcaption className="ow-image-caption">
            {caption}
          </figcaption>
        )}
      </figure>
    </NodeViewWrapper>
  );
};
