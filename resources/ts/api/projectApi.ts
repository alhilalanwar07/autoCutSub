import type {
    EditorEndpoints,
    ProjectPayload,
    SavedStylePreset,
    StylePreset,
    SubtitleWord,
    TranscribeApiResponse,
    TranscriptionSource,
} from '../types';

export class ApiHttpError extends Error {
    public readonly status: number;
    public readonly payload?: unknown;

    constructor(message: string, status: number, payload?: unknown) {
        super(message);
        this.name = 'ApiHttpError';
        this.status = status;
        this.payload = payload;
    }
}

export function getCsrfToken(): string {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]');
    return meta?.content ?? '';
}

export interface SyncSegmentItem {
    start_seconds: number;
    end_seconds: number;
    text: string;
    words?: SubtitleWord[];
}

export class ProjectApiClient {
    private readonly endpoints: EditorEndpoints;

    constructor(endpoints: EditorEndpoints) {
        this.endpoints = endpoints;
    }

    async saveProject(body: Partial<ProjectPayload>): Promise<{ data?: ProjectPayload }> {
        if (!this.endpoints.saveProjectUrl) {
            return {};
        }

        const res = await fetch(this.endpoints.saveProjectUrl, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: JSON.stringify(body),
        });

        if (!res.ok) {
            throw new ApiHttpError(`Gagal menyimpan proyek (HTTP ${res.status}).`, res.status);
        }

        return (await res.json()) as { data?: ProjectPayload };
    }

    async syncSegments(payload: {
        segments: SyncSegmentItem[];
        transcription_source: TranscriptionSource;
        language: string;
    }): Promise<{ data?: ProjectPayload }> {
        if (!this.endpoints.syncSegmentsUrl) {
            return {};
        }

        const res = await fetch(this.endpoints.syncSegmentsUrl, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            throw new ApiHttpError(`Gagal menyinkronkan segmen (HTTP ${res.status}).`, res.status);
        }

        return (await res.json()) as { data?: ProjectPayload };
    }

    async transcribeAudio(
        mp3Blob: Blob,
        language: string
    ): Promise<{ response: Response; payload: TranscribeApiResponse | null }> {
        const formData = new FormData();
        formData.append('audio', mp3Blob, 'audio.mp3');
        if (language) {
            formData.append('language', language);
        }

        const response = await fetch(this.endpoints.transcribeUrl, {
            method: 'POST',
            headers: {
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: formData,
        });

        let payload: TranscribeApiResponse | null = null;
        try {
            payload = (await response.json()) as TranscribeApiResponse;
        } catch {
            payload = null;
        }

        return { response, payload };
    }

    async createPreset(payload: {
        name: string;
        settings: StylePreset;
        is_default: boolean;
    }): Promise<SavedStylePreset> {
        const res = await fetch(this.endpoints.presetsUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            throw new ApiHttpError(`Gagal menyimpan preset (HTTP ${res.status}).`, res.status);
        }

        const json = (await res.json()) as { data: SavedStylePreset };
        return json.data;
    }

    async deletePreset(presetId: number): Promise<void> {
        const res = await fetch(`${this.endpoints.presetsUrl}/${presetId}`, {
            method: 'DELETE',
            headers: {
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
        });

        if (!res.ok) {
            throw new ApiHttpError(`Gagal menghapus preset (HTTP ${res.status}).`, res.status);
        }
    }
}
