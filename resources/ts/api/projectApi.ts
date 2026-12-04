import type {
    AudioEnergyPeak,
    EditorEndpoints,
    ProjectClipDto,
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

    async createClip(payload: {
        title: string;
        hook_text?: string | null;
        start_seconds: number;
        end_seconds: number;
        viral_score?: number | null;
        viral_reason?: string | null;
    }): Promise<ProjectClipDto> {
        if (!this.endpoints.clipsUrl) {
            throw new Error('Endpoint klip belum tersedia.');
        }

        const res = await fetch(this.endpoints.clipsUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            const msg = await this.readErrorMessage(res, `Gagal menyimpan klip (HTTP ${res.status}).`);
            throw new ApiHttpError(msg, res.status);
        }

        const json = (await res.json()) as { data: ProjectClipDto };
        return json.data;
    }

    async updateClip(clipId: number, payload: Partial<ProjectClipDto>): Promise<ProjectClipDto> {
        if (!this.endpoints.clipsUrl) {
            throw new Error('Endpoint klip belum tersedia.');
        }

        const res = await fetch(`${this.endpoints.clipsUrl}/${clipId}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            const msg = await this.readErrorMessage(res, `Gagal memperbarui klip (HTTP ${res.status}).`);
            throw new ApiHttpError(msg, res.status);
        }

        const json = (await res.json()) as { data: ProjectClipDto };
        return json.data;
    }

    async deleteClip(clipId: number): Promise<void> {
        if (!this.endpoints.clipsUrl) {
            throw new Error('Endpoint klip belum tersedia.');
        }

        const res = await fetch(`${this.endpoints.clipsUrl}/${clipId}`, {
            method: 'DELETE',
            headers: {
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
        });

        if (!res.ok) {
            const msg = await this.readErrorMessage(res, `Gagal menghapus klip (HTTP ${res.status}).`);
            throw new ApiHttpError(msg, res.status);
        }
    }

    async discoverClips(payload: {
        max_clips: number;
        min_duration?: number;
        max_duration?: number;
        replace_existing?: boolean;
        audio_peaks?: AudioEnergyPeak[];
    }): Promise<{ model?: string; created: number; data: ProjectClipDto[] }> {
        if (!this.endpoints.discoverClipsUrl) {
            throw new Error('Endpoint AI Viral Finder belum tersedia.');
        }

        const res = await fetch(this.endpoints.discoverClipsUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': getCsrfToken(),
                Accept: 'application/json',
            },
            body: JSON.stringify(payload),
        });

        if (!res.ok) {
            const msg = await this.readErrorMessage(res, `AI Viral Finder gagal (HTTP ${res.status}).`);
            throw new ApiHttpError(msg, res.status);
        }

        return (await res.json()) as { model?: string; created: number; data: ProjectClipDto[] };
    }

    private async readErrorMessage(res: Response, fallback: string): Promise<string> {
        try {
            const body = (await res.json()) as { message?: string };
            if (body?.message && body.message.trim() !== '') {
                return body.message.trim();
            }
        } catch {
            // ignore non-json error payloads
        }
        return fallback;
    }
}
