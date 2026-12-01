import { useEffect, useRef, useState } from "react";

import {
    BrowserRouter,
    Routes,
    Route,
    Navigate,
    Link,
    useNavigate,
    useParams,
} from "react-router-dom";

import {
    LogOut,
    Plus,
    Sprout,
    Activity,
    ArrowLeft,
    Trash2,
    Pencil,
    CheckCircle2,
    Leaf,
    MapPin,
    Search,
    HandHeart,
    UserRound,
    X,
} from "lucide-react";

import { api, message } from "./api";
import Landing, { Brand } from "./Landing";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, PlantPhoto, PlantPhotoField } from "./PlantPhoto";


// ==========================================
// 1. MAIN LAYOUT
// ==========================================

function Layout({ children, logout }) {
    return (
        <>
            <header className="top">
                <Brand to="/plants">
                    <span className="brand-context">Plant Health</span>
                </Brand>

                <button className="ghost" onClick={logout}>
                    <LogOut size={16} />
                    Logout
                </button>
            </header>

            <main className="container">
                {children}
            </main>
        </>
    );
}


// ==========================================
// 2. LOGIN AND REGISTRATION
// ==========================================

function Auth({ mode, onLogin }) {
    const nav = useNavigate();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit(e) {
        e.preventDefault();

        setError("");
        setBusy(true);

        try {
            if (mode === "register") {
                await api.post("/auth/register", {
                    name,
                    email,
                    password,
                });
            }

            const form = new URLSearchParams();
            form.set("username", email);
            form.set("password", password);

            const { data } = await api.post(
                "/auth/login",
                form,
                {
                    headers: {
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                }
            );

            localStorage.setItem("plant_token", data.access_token);

            onLogin();
            nav("/plants");
        } catch (err) {
            setError(message(err));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="auth-wrap">
            {mode === "login" && (
                <Link className="button button-outline auth-back" to="/">
                    <ArrowLeft size={16} aria-hidden="true" />
                    Back to Home
                </Link>
            )}

            <div className="auth-side">
                <Brand />

                <h1>
                    Grow healthier plants, one observation at a time.
                </h1>

                <p>
                    Keep track of your garden, record symptoms and
                    revisit your plant history.
                </p>

            </div>

            <div className="auth-panel">
                <h2>
                    {mode === "register"
                        ? "Create your account"
                        : "Welcome back"}
                </h2>

                <p className="muted">
                    {mode === "register"
                        ? "Start organizing your garden today."
                        : "Sign in to manage your plants."}
                </p>

                <form onSubmit={submit}>
                    {mode === "register" && (
                        <label>
                            Full name
                            <input
                                required
                                minLength={2}
                                maxLength={100}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Your name"
                            />
                        </label>
                    )}

                    <label>
                        Email address
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="you@example.com"
                        />
                    </label>

                    <label>
                        Password
                        <input
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="At least 8 characters"
                        />
                    </label>

                    {error && (
                        <p className="error">{error}</p>
                    )}

                    <button className="primary" disabled={busy}>
                        {busy
                            ? "Please wait..."
                            : mode === "register"
                                ? "Create account"
                                : "Sign in"}
                    </button>
                </form>

                <p className="muted foot">
                    {mode === "register"
                        ? "Already have an account?"
                        : "New to LeafLens?"}{" "}

                    <Link
                        to={mode === "register" ? "/login" : "/register"}
                    >
                        {mode === "register"
                            ? "Sign in"
                            : "Create account"}
                    </Link>
                </p>
            </div>
        </div>
    );
}


// ==========================================
// 3. PLANTS PAGE
// ==========================================

function Plants() {
    const [plants, setPlants] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(null);

    const [form, setForm] = useState({
        plant_name: "",
        plant_type: "",
        location: "",
        description: "",
    });

    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState("");
    const [photoError, setPhotoError] = useState("");
    const [photo, setPhoto] = useState(null);
    const [existingPhoto, setExistingPhoto] = useState(false);
    const [removePhoto, setRemovePhoto] = useState(false);
    const [photoVersions, setPhotoVersions] = useState({});
    const dialogRef = useRef(null);
    const openerRef = useRef(null);
    const addButtonRef = useRef(null);

    function openForm(event, plant) {
        openerRef.current = event.currentTarget;
        setFormError("");
        setPhotoError("");
        setPhoto(null);
        setExistingPhoto(Boolean(plant?.has_photo));
        setRemovePhoto(false);
        if (plant) {
            setEditing(plant.id);
            setForm({
                plant_name: plant.plant_name,
                plant_type: plant.plant_type,
                location: plant.location || "",
                description: plant.description || "",
            });
        } else {
            reset();
        }
        dialogRef.current.showModal();
        dialogRef.current.querySelector("input").focus();
    }

    function closeForm() {
        dialogRef.current.close();
    }

    function restoreFocus() {
        setPhoto(null);
        setExistingPhoto(false);
        const opener = openerRef.current;
        (opener?.isConnected ? opener : addButtonRef.current)?.focus();
    }

    function selectPhoto(file) {
        if (!file) return;
        if (!PHOTO_TYPES.split(",").includes(file.type)) {
            setPhotoError("Choose a JPEG, PNG, or WebP photo.");
            return;
        }
        if (!file.size || file.size > MAX_PHOTO_BYTES) {
            setPhotoError("Choose a non-empty photo no larger than 5 MB.");
            return;
        }
        setPhotoError("");
        setPhoto(file);
        setRemovePhoto(false);
    }

    function clearPhoto() {
        setPhoto(null);
        setRemovePhoto(existingPhoto);
        setPhotoError("");
    }

    // Fetch all plants
    async function load() {
        setLoading(true);

        try {
            const response = await api.get("/plants");
            setPlants(response.data);
            setError("");
        } catch (e) {
            setError(message(e));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, []);

    // Reset plant form
    function reset() {
        setEditing(null);

        setForm({
            plant_name: "",
            plant_type: "",
            location: "",
            description: "",
        });
    }

    // Create or update plant
    async function save(e) {
        e.preventDefault();

        setSaving(true);
        setFormError("");

        try {
            const data = {
                ...form,
                location: form.location.trim() || null,
                description: form.description.trim() || null,
            };

            if (photo || removePhoto) {
                const payload = new FormData();
                payload.append("data", JSON.stringify(data));
                if (photo) payload.append("photo", photo);
                if (removePhoto) payload.append("remove_photo", "true");

                if (editing) {
                    const { data: updated } = await api.patch(`/plants/${editing}/with-photo`, payload);
                    setPlants((current) => current.map((plant) => plant.id === editing ? updated : plant));
                    if (photo) {
                        setPhotoVersions((versions) => ({
                            ...versions,
                            [editing]: (versions[editing] ?? 0) + 1,
                        }));
                    }
                } else {
                    await api.post("/plants/with-photo", payload);
                }
            } else if (editing) {
                await api.patch(`/plants/${editing}`, data);
            } else {
                await api.post("/plants", data);
            }

            reset();
            closeForm();
            await load();
        } catch (e) {
            setFormError(message(e));
        } finally {
            setSaving(false);
        }
    }

    // Delete plant
    async function remove(id) {
        const confirmed = window.confirm(
            "Delete this plant and all its analysis history?"
        );

        if (!confirmed) {
            return;
        }

        try {
            await api.delete(`/plants/${id}`);
            await load();
        } catch (e) {
            setError(message(e));
        }
    }

    return (
        <div className="garden">
            <header className="garden-heading">
                <div>
                    <h1>My Garden</h1>
                    <p className="muted">Manage your plants and track their health over time.</p>
                </div>
                <button className="button garden-add" ref={addButtonRef} onClick={openForm}>
                    <Plus size={18} aria-hidden="true" />
                    Add Plant
                </button>
            </header>

            <section aria-labelledby="garden-collection">
                <div className="garden-collection-heading">
                    <h2 id="garden-collection">Your collection</h2>
                    {(!loading || plants.length > 0) && (
                        <span className="garden-count">
                            <Sprout size={16} aria-hidden="true" />
                            {plants.length} {plants.length === 1 ? "plant" : "plants"}
                        </span>
                    )}
                </div>

                {error && <p className="error" role="alert">{error}</p>}

                {loading && plants.length === 0 ? (
                    <p className="muted" role="status">Loading plants...</p>
                ) : (
                    <>
                        {plants.length === 0 && (
                            <div className="garden-empty">
                                <h3>Your garden starts here</h3>
                                <p className="muted">Add your first plant to start tracking its health.</p>
                            </div>
                        )}
                        <div className="garden-grid">
                            {plants.map((p) => (
                                <article className="garden-card" key={p.id}>
                                    <div className="garden-card-media">
                                        <PlantPhoto
                                            plantId={p.has_photo ? p.id : null}
                                            version={photoVersions[p.id] ?? 0}
                                            alt={`Photo of ${p.plant_name}`}
                                        />
                                    </div>
                                    <div className="garden-card-content">
                                        <div className="garden-card-heading">
                                            <h3>{p.plant_name}</h3>
                                            <p className="garden-type">{p.plant_type}</p>
                                        </div>

                                        <p className="muted garden-location">
                                            <MapPin size={15} aria-hidden="true" />
                                            {p.location || "Location not specified"}
                                        </p>
                                        {p.description && <p className="garden-description">{p.description}</p>}

                                        <div className="garden-actions">
                                            <Link className="small-btn" to={`/plants/${p.id}`}>
                                                <Activity size={15} aria-hidden="true" />
                                                Health Log
                                            </Link>
                                            <button
                                                className="icon-btn"
                                                title="Edit"
                                                aria-label={`Edit ${p.plant_name}`}
                                                onClick={(event) => openForm(event, p)}
                                            >
                                                <Pencil size={16} aria-hidden="true" />
                                            </button>
                                            <button
                                                className="icon-btn danger"
                                                title="Delete"
                                                aria-label={`Delete ${p.plant_name}`}
                                                onClick={() => remove(p.id)}
                                            >
                                                <Trash2 size={16} aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            ))}
                            <button type="button" className="garden-add-card" onClick={openForm}>
                                <span className="icon-tile"><Plus size={20} aria-hidden="true" /></span>
                                Add New Plant
                            </button>
                        </div>
                    </>
                )}
            </section>

            <dialog
                className="garden-dialog"
                ref={dialogRef}
                aria-labelledby="garden-dialog-title"
                aria-describedby="garden-dialog-description"
                onCancel={(event) => { if (saving) event.preventDefault(); }}
                onClose={restoreFocus}
            >
                <div className="garden-dialog-heading">
                    <div>
                        <h2 id="garden-dialog-title">{editing ? "Edit plant" : "Add a plant"}</h2>
                        <p id="garden-dialog-description" className="muted">Tell us about the plant you care for.</p>
                    </div>
                    <button className="icon-btn" type="button" aria-label="Close plant form" disabled={saving} onClick={closeForm}>
                        <X size={19} aria-hidden="true" />
                    </button>
                </div>

                <form onSubmit={save}>
                    <label>
                        Plant name
                        <input
                            required
                            minLength={2}
                            maxLength={100}
                            value={form.plant_name}
                            onChange={(e) =>
                                setForm({
                                    ...form,
                                    plant_name: e.target.value,
                                })
                            }
                            placeholder="e.g. Rose"
                        />
                    </label>

                    <label>
                        Plant type
                        <input
                            required
                            minLength={2}
                            maxLength={100}
                            value={form.plant_type}
                            onChange={(e) =>
                                setForm({
                                    ...form,
                                    plant_type: e.target.value,
                                })
                            }
                            placeholder="e.g. Flowering plant"
                        />
                    </label>

                    <label>
                        Location <span className="muted">(optional)</span>
                        <input
                            maxLength={255}
                            value={form.location}
                            onChange={(e) =>
                                setForm({
                                    ...form,
                                    location: e.target.value,
                                })
                            }
                            placeholder="e.g. Balcony"
                        />
                    </label>

                    <label>
                        Description <span className="muted">(optional)</span>
                        <textarea
                            rows="3"
                            value={form.description}
                            onChange={(e) =>
                                setForm({
                                    ...form,
                                    description: e.target.value,
                                })
                            }
                            placeholder="Notes about your plant"
                        />
                    </label>

                    <PlantPhotoField
                        plantId={existingPhoto && !removePhoto ? editing : null}
                        file={photo}
                        disabled={saving}
                        error={photoError}
                        onSelect={selectPhoto}
                        onRemove={clearPhoto}
                    />

                    {formError && <p className="error" role="alert">{formError}</p>}

                    <div className="garden-dialog-actions">
                        <button type="button" className="secondary" disabled={saving} onClick={closeForm}>
                            {editing ? "Cancel editing" : "Cancel"}
                        </button>
                        <button className="primary" disabled={saving}>
                            {saving ? "Saving..." : editing ? "Save changes" : "Add plant"}
                        </button>
                    </div>
                </form>
            </dialog>
        </div>
    );
}


// Sri Lanka date and time formatter
function formatSriLankaTime(value) {
    if (!value) return "Date unavailable";

    const raw = String(value).trim();

    const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw)
        ? raw
        : `${raw}Z`;

    const date = new Date(normalized);

    if (Number.isNaN(date.getTime())) {
        return "Invalid date";
    }

    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Colombo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
    }).format(date);
}

// ==========================================
// 4. PLANT DETAILS AND GEMINI AI ANALYSIS
// ==========================================

function PlantDetail() {
    const { id } = useParams();

    const [plant, setPlant] = useState(null);
    const [items, setItems] = useState([]);
    const [symptoms, setSymptoms] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [image, setImage] = useState(null);
    const [preview, setPreview] = useState(null);
    const analysisImageInputRef = useRef(null);

    // Fetch plant details and analysis history
    async function load() {
        try {
            const [p, a] = await Promise.all([
                api.get(`/plants/${id}`),
                api.get(`/plants/${id}/analyses`),
            ]);

            setPlant(p.data);
            setItems(a.data);
            setError("");
        } catch (e) {
            setError(message(e));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, [id]);

    useEffect(() => {
        if (!image) {
            setPreview(null);
            return;
        }

        const url = URL.createObjectURL(image);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [image]);

    function clearAnalysisImage() {
        setImage(null);
        if (analysisImageInputRef.current) {
            analysisImageInputRef.current.value = "";
        }
    }

    // Handle image selection
    function handleImageChange(event) {
        const file = event.target.files[0];

        if (!file) {
            return;
        }

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            setError("Only JPG, PNG and WebP images are allowed.");
            event.target.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError("Image must be 5 MB or smaller.");
            event.target.value = "";
            return;
        }

        setImage(file);
        setError("");
    }

    // Send symptoms to FastAPI -> Gemini AI
    async function submit(e) {
        e.preventDefault();

        if (busy || !symptoms.trim()) {
            return;
        }

        setBusy(true);
        setError("");

        try {
            const formData = new FormData();

            formData.append("symptoms", symptoms.trim());

            if (image) {
                formData.append("image", image);
            }

            await api.post(
                `/plants/${id}/analyses`,
                formData
            );

            setSymptoms("");
            clearAnalysisImage();
            await load();
        } catch (e) {
            setError(message(e));
        } finally {
            setBusy(false);
        }
    }

    if (loading) {
        return <p>Loading...</p>;
    }

    return (
        <>
            <Link className="back" to="/plants">
                <ArrowLeft size={17} />
                Back to my plants
            </Link>

            {plant && (
                <div className="detail-hero">
                    <span className="icon-tile"><Leaf size={30} aria-hidden="true" /></span>

                    <div>
                        <p className="eyebrow">
                            PLANT HEALTH JOURNAL
                        </p>

                        <h1>{plant.plant_name}</h1>

                        <p>
                            {plant.plant_type} ·{" "}
                            {plant.location || "No location added"}
                        </p>
                    </div>
                </div>
            )}

            <div className="columns">
                <section>
                    <h2>AI Analysis History</h2>

                    <p className="muted">
                        Your plant health analyses, newest first.
                    </p>

                    {items.length === 0 ? (
                        <div className="empty">
                            <span className="icon-tile"><Sprout size={25} aria-hidden="true" /></span>

                            <h3>No analyses yet</h3>

                            <p>
                                Enter your plant symptoms to get AI-powered guidance.
                            </p>
                        </div>
                    ) : (
                        <div className="history">
                            {items.map((a) => (
                                <article
                                    className="history-item"
                                    key={a.id}
                                >
                                    <div className="history-meta">
                                        <CheckCircle2 size={17} />
                                        {formatSriLankaTime(a.created_at)}
                                    </div>

                                    <p>
                                        <strong>Observed Symptoms:</strong>{" "}
                                        {a.symptoms}
                                    </p>


                                    <h3>Gemini AI Analysis</h3>

                                    <div className="ai-result">
                                        {a.ai_response &&
                                            typeof a.ai_response === "object" &&
                                            !Array.isArray(a.ai_response) ? (
                                            <>
                                                <h4><Leaf size={17} aria-hidden="true" /> Possible Issue</h4>
                                                <p>
                                                    {a.ai_response.possible_issue ||
                                                        "Not available"}
                                                </p>

                                                <h4><Search size={17} aria-hidden="true" /> Explanation</h4>
                                                <p>
                                                    {a.ai_response.explanation ||
                                                        "Not available"}
                                                </p>

                                                <h4><HandHeart size={17} aria-hidden="true" /> Care Suggestions</h4>
                                                {Array.isArray(
                                                    a.ai_response.care_suggestions
                                                ) &&
                                                    a.ai_response.care_suggestions.length > 0 ? (
                                                    <ul>
                                                        {a.ai_response.care_suggestions.map(
                                                            (suggestion, index) => (
                                                                <li key={index}>
                                                                    {suggestion}
                                                                </li>
                                                            )
                                                        )}
                                                    </ul>
                                                ) : (
                                                    <p>No care suggestions available.</p>
                                                )}

                                                <h4><UserRound size={17} aria-hidden="true" /> Expert Advice</h4>
                                                <p>
                                                    {a.ai_response.expert_advice_needed
                                                        ? "Expert agricultural advice is recommended."
                                                        : "Expert advice is not currently indicated."}
                                                </p>
                                            </>
                                        ) : typeof a.ai_response === "string" ? (
                                            <p>{a.ai_response}</p>
                                        ) : (
                                            <p>
                                                No structured AI analysis available
                                                for this observation.
                                            </p>
                                        )}
                                    </div>

                                </article>
                            ))}
                        </div>
                    )}
                </section>

                <aside className="form-card">
                    <h2>
                        <Activity size={20} />
                        Analyze Plant
                    </h2>

                    <p className="muted">
                        Describe the symptoms you observe on your plant.
                        Gemini AI will suggest possible causes and care tips.
                    </p>

                    <form onSubmit={submit}>
                        <label>
                            Observed symptoms
                            <textarea
                                required
                                minLength={10}
                                maxLength={3000}
                                rows="7"
                                value={symptoms}
                                onChange={(e) =>
                                    setSymptoms(e.target.value)
                                }
                                placeholder="e.g. The leaves are turning yellow and have brown spots..."
                            />
                        </label>

                        <label>
                            Plant / Leaf Image (optional)

                            <input
                                type="file"
                                ref={analysisImageInputRef}
                                accept="image/jpeg,image/png,image/webp"
                                onChange={handleImageChange}
                                disabled={busy}
                            />
                            <span className="field-hint">JPG, PNG or WebP. Maximum 5 MB.</span>
                        </label>

                        {preview && (
                            <div style={{ marginTop: "12px" }}>
                                <img
                                    src={preview}
                                    alt="Plant preview"
                                    style={{
                                        maxWidth: "250px",
                                        width: "100%",
                                        borderRadius: "8px"
                                    }}
                                />

                                <button
                                    type="button"
                                    className="secondary"
                                    disabled={busy}
                                    onClick={clearAnalysisImage}
                                >
                                    Remove Image
                                </button>
                            </div>
                        )}

                        {error && (
                            <p className="error">{error}</p>
                        )}

                        <button className="primary" disabled={busy}>
                            {busy ? "Analyzing plant..." : "Analyze Plant"}
                        </button>
                    </form>

                    <p className="hint">
                        Gemini AI provides possible plant health problems,
                        care recommendations, and prevention tips.
                        Results are guidance, not a confirmed diagnosis.
                    </p>
                </aside>
            </div>
        </>
    );
}


// ==========================================
// 5. PROTECTED ROUTE
// ==========================================

function Protected({ children, token }) {
    return token ? (
        children
    ) : (
        <Navigate to="/login" replace />
    );
}


// ==========================================
// 6. APPLICATION ROUTES
// ==========================================

function AppRoutes() {
    const [token, setToken] = useState(
        !!localStorage.getItem("plant_token")
    );

    const nav = useNavigate();

    function logout() {
        localStorage.removeItem("plant_token");
        setToken(false);
        nav("/login");
    }

    return (
        <Routes>
            <Route path="/" element={<Landing />} />
            <Route
                path="/login"
                element={
                    token ? (
                        <Navigate to="/plants" />
                    ) : (
                        <Auth
                            mode="login"
                            onLogin={() => setToken(true)}
                        />
                    )
                }
            />

            <Route
                path="/register"
                element={
                    token ? (
                        <Navigate to="/plants" />
                    ) : (
                        <Auth
                            mode="register"
                            onLogin={() => setToken(true)}
                        />
                    )
                }
            />

            <Route
                path="/plants"
                element={
                    <Protected token={token}>
                        <Layout logout={logout}>
                            <Plants />
                        </Layout>
                    </Protected>
                }
            />

            <Route
                path="/plants/:id"
                element={
                    <Protected token={token}>
                        <Layout logout={logout}>
                            <PlantDetail />
                        </Layout>
                    </Protected>
                }
            />

            <Route
                path="*"
                element={
                    <Navigate
                        to={token ? "/plants" : "/login"}
                        replace
                    />
                }
            />
        </Routes>
    );
}


// ==========================================
// 7. MAIN APP
// ==========================================

export default function App() {
    return (
        <BrowserRouter>
            <AppRoutes />
        </BrowserRouter>
    );
}
