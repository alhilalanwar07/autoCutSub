import { createEditorComponent, type EditorState } from './state/editorStore';

declare global {
    interface Window {
        autoCutSubEditor?: typeof createEditorComponent;
        Alpine?: {
            data: (name: string, callback: () => EditorState) => void;
        };
    }
}

window.autoCutSubEditor = createEditorComponent;

document.addEventListener('alpine:init', () => {
    window.Alpine?.data('autoCutSubEditor', createEditorComponent);
});
