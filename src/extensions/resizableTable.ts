/**
 * The table of the editor, with the column resizing a writer expects.
 *
 * The stock table extension only registers the resizing plugin when the
 * editor is already editable. OpenWrite creates the editor read-only and
 * releases it once the session is loaded, so the plugin would never arrive
 * and no column could ever be resized. Registering it here keeps the handles
 * there; the plugin itself ignores a pointer while the editor is read-only.
 */
import Table from '@tiptap/extension-table';
import { columnResizing, tableEditing } from '@tiptap/pm/tables';

export const ResizableTable = Table.extend({
  addProseMirrorPlugins() {
    return [
      columnResizing({
        handleWidth: this.options.handleWidth,
        cellMinWidth: this.options.cellMinWidth,
        defaultCellMinWidth: this.options.cellMinWidth,
        View: this.options.View,
        lastColumnResizable: this.options.lastColumnResizable,
      }),
      tableEditing({ allowTableNodeSelection: this.options.allowTableNodeSelection }),
    ];
  },
});
