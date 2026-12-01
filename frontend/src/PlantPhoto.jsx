import { useEffect, useState } from "react";
import { ImagePlus, Sprout } from "lucide-react";
import { api } from "./api";

export const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function PlantPhoto({ plantId, version, file, alt }) {
    const [preview, setPreview] = useState(null);

    useEffect(() => {
        if (!plantId && !file) return;
        const controller = new AbortController();
        let url;

        function show(blob) {
            if (controller.signal.aborted) return;
            url = URL.createObjectURL(blob);
            setPreview({ plantId, version, file, url });
        }

        if (file) {
            show(file);
        } else {
            api.get(`/plants/${plantId}/photo`, {
                responseType: "blob",
                signal: controller.signal,
            }).then(({ data }) => show(data)).catch(() => {
                if (!controller.signal.aborted) setPreview(null);
            });
        }

        return () => {
            controller.abort();
            if (url) URL.revokeObjectURL(url);
        };
    }, [plantId, version, file]);

    const url = preview?.plantId === plantId && preview?.version === version &&
        preview?.file === file ? preview?.url : null;

    return url
        ? <img src={url} alt={alt} onError={() => setPreview(null)} />
        : <Sprout size={34} strokeWidth={1.4} aria-hidden="true" />;
}

export function PlantPhotoField({ plantId, file, disabled, error, onSelect, onRemove }) {
    const [dragging, setDragging] = useState(false);

    return (
        <div className="garden-photo-field">
            <div className="garden-photo-label">Plant Photo <span className="muted">(optional)</span></div>
            <div className="garden-photo-controls">
                {(file || plantId) && (
                    <div className="garden-photo-preview">
                        <PlantPhoto file={file} plantId={plantId} alt="Plant photo preview" />
                    </div>
                )}
                <label
                    className={`garden-photo-drop${dragging ? " is-dragging" : ""}`}
                    onDragOver={(event) => {
                        event.preventDefault();
                        if (!disabled) setDragging(true);
                    }}
                    onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
                    }}
                    onDrop={(event) => {
                        event.preventDefault();
                        setDragging(false);
                        if (!disabled) onSelect(event.dataTransfer.files[0]);
                    }}
                >
                    <input type="file" accept={PHOTO_TYPES} disabled={disabled} aria-label="Plant Photo"
                        aria-describedby="garden-photo-hint"
                        onChange={(event) => {
                            onSelect(event.target.files[0]);
                            event.target.value = "";
                        }}
                    />
                    <ImagePlus size={18} aria-hidden="true" />
                    <span>{file || plantId ? "Replace photo" : "Choose a photo or drop it here"}</span>
                </label>
            </div>
            <div className="garden-photo-help">
                <span className="muted" id="garden-photo-hint">JPEG, PNG or WebP · Up to 5 MB</span>
                {(file || plantId) && (
                    <button type="button" className="garden-photo-remove" onClick={onRemove} disabled={disabled}>
                        Remove photo
                    </button>
                )}
            </div>
            {error && <p className="error" role="alert">{error}</p>}
        </div>
    );
}
