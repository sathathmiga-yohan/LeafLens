import { Link } from "react-router-dom";
import { Activity, ArrowRight, BookOpen, Camera, Leaf, ScanSearch, Sprout } from "lucide-react";
import houseplant from "./assets/rubber-plant.webp";
import plantHealth from "./assets/plant-health.webp";
import diseaseDetection from "./assets/disease-detection.webp";
import plantJournal from "./assets/plant-journal.webp";
import "./Landing.css";

const features = [
    {
        icon: Activity,
        image: plantHealth,
        alt: "A woman examining a healthy monstera leaf",
        title: "Plant Health Analysis",
        description: "Describe what you see and get AI-powered explanations and care suggestions.",
    },
    {
        icon: ScanSearch,
        image: diseaseDetection,
        alt: "A hand holding a green leaf with brown spots and yellow halos",
        title: "Disease Detection",
        description: "Add a photo to your observation to help identify possible diseases and other causes.",
    },
    {
        icon: BookOpen,
        image: plantJournal,
        alt: "An open botanical journal beside a potted peperomia",
        title: "Plant Health Journal",
        description: "Keep observations and past analyses together for each plant in your collection.",
    },
];

const steps = [
    { icon: Sprout, title: "Add your plant", description: "Give it a name and type to start its own health journal." },
    { icon: Camera, title: "Record what you see", description: "Describe the symptoms and attach a clear photo of the plant or leaf if you have one." },
    { icon: BookOpen, title: "Review your analysis", description: "Read possible causes and care suggestions, then revisit the entry in your plant's history." },
];

export function Brand({ to = "/", children }) {
    return (
        <Link to={to} className="brand">
            <span className="brand-mark"><Leaf size={19} aria-hidden="true" /></span>
            LeafLens
            {children}
        </Link>
    );
}

function scrollToWorkflow(event) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
    }

    const { hash } = event.currentTarget;
    const section = document.getElementById(hash.slice(1));
    if (!section || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
    }

    event.preventDefault();
    if (window.location.hash !== hash) {
        window.history.pushState(window.history.state, "", hash);
    }
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: "smooth" });
}

export default function Landing() {
    return (
        <div className="landing" id="home">
            <header className="site-header">
                <div className="site-width site-nav">
                    <Brand />
                    <nav aria-label="Main navigation">
                        <a href="#home">Home</a>
                        <a href="#features">Features</a>
                        <a href="#about" onClick={scrollToWorkflow}>How It Works</a>
                    </nav>
                    <Link className="button button-outline" to="/login">Login <ArrowRight size={16} aria-hidden="true" /></Link>
                </div>
            </header>

            <main>
                <section className="landing-hero" aria-labelledby="landing-title">
                    <div className="site-width hero-grid">
                        <div className="hero-copy">
                            <h1 id="landing-title">Understand Your Plants. <span>Grow with Confidence.</span></h1>
                            <p>Find out what may be affecting your plants. LeafLens uses AI to analyze symptoms, identify possible diseases, and suggest care you can try.</p>
                            <div className="hero-actions">
                                <Link className="button" to="/login">Get Started <ArrowRight size={18} aria-hidden="true" /></Link>
                                <a className="text-link" href="#about">How it works</a>
                            </div>
                        </div>
                        <figure className="hero-photo">
                            <img src={houseplant} alt="Variegated rubber plant in a ribbed white ceramic pot" width="1000" height="1000" fetchPriority="high" />
                        </figure>
                    </div>
                </section>

                <section id="features" className="site-width site-section landing-features" aria-labelledby="features-title">
                    <h2 id="features-title">Tools for healthier plants</h2>
                    <div className="feature-grid">
                        {features.map(({ icon: Icon, image, alt, title, description }) => (
                            <article className="feature" key={title}>
                                <img className="feature-image" src={image} alt={alt} width="960" height="640" loading="lazy" decoding="async" />
                                <div className="feature-copy">
                                    <span className="icon-tile"><Icon size={19} aria-hidden="true" /></span>
                                    <h3>{title}</h3>
                                    <p>{description}</p>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>

                <section id="about" className="workflow" aria-labelledby="workflow-title" tabIndex={-1}>
                    <div className="site-width site-section">
                        <h2 id="workflow-title">How It Works</h2>
                        <p className="workflow-intro">From your first observation to a clearer picture of your plant’s health.</p>
                        <ol className="workflow-grid" role="list">
                            {steps.map(({ icon: Icon, title, description }, index) => (
                                <li className="workflow-step" key={title}>
                                    <span className="workflow-icon"><Icon size={22} aria-hidden="true" /></span>
                                    <div className="workflow-step-copy">
                                        <span className="workflow-number" aria-hidden="true">0{index + 1}</span>
                                        <h3>{title}</h3>
                                        <p>{description}</p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </div>
                </section>
            </main>
        </div>
    );
}
