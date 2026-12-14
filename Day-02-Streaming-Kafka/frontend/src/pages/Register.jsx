import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { CheckIcon, PulseMark } from "../icons.jsx";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const from = location.state?.from;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await register(email, password, fullName);
      navigate(from || "/");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-aside">
        <span className="auth-mark"><PulseMark size={26} /></span>
        <p className="eyebrow">Join StreamPulse</p>
        <h1>Your next favorite starts here.</h1>
        <p>
          Create an account to build a cart, check out securely and follow each order
          from confirmation to delivery.
        </p>
        <ul className="auth-points">
          <li><CheckIcon size={17} /> One account for cart and orders</li>
          <li><CheckIcon size={17} /> Clear, real-time order tracking</li>
          <li><CheckIcon size={17} /> Complimentary delivery on every order</li>
        </ul>
      </div>
      <form className="panel auth-card" onSubmit={submit}>
        <h2>Create your account</h2>
        <p className="muted">It only takes a moment.</p>
        {error && <div className="alert error">{error}</div>}
        <label className="field">
          <span>Full name</span>
          <input
            className="input"
            required
            autoComplete="name"
            placeholder="Your name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Email address</span>
          <input
            className="input"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Password <small>8 characters minimum</small></span>
          <input
            className="input"
            type="password"
            minLength={8}
            required
            autoComplete="new-password"
            placeholder="Create a password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button className="btn btn-lg full-width" disabled={busy}>
          {busy ? "Creating account..." : "Create account"}
        </button>
        <p className="auth-switch">
          Already have an account? <Link to="/login" state={location.state}>Sign in</Link>
        </p>
      </form>
    </div>
  );
}
