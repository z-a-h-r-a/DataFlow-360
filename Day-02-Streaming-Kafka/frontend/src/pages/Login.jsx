import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import { CheckIcon, PulseMark } from "../icons.jsx";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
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
      const user = await login(email, password);
      navigate(from || (user.role === "ADMIN" ? "/admin" : "/"));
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
        <p className="eyebrow">Welcome back</p>
        <h1>A quieter way to shop well.</h1>
        <p>
          Sign in to check out faster, revisit your cart and follow every order through
          the live StreamPulse pipeline.
        </p>
        <ul className="auth-points">
          <li><CheckIcon size={17} /> Saved cart and order history</li>
          <li><CheckIcon size={17} /> Real-time delivery tracking</li>
          <li><CheckIcon size={17} /> A considered collection, always</li>
        </ul>
      </div>
      <form className="panel auth-card" onSubmit={submit}>
        <h2>{from ? "Sign in to continue" : "Sign in"}</h2>
        <p className="muted">
          {from ? "Your cart and checkout details are waiting." : "Access your StreamPulse account."}
        </p>
        {error && <div className="alert error">{error}</div>}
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
          <span>Password</span>
          <input
            className="input"
            type="password"
            required
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <button className="btn btn-lg full-width" disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
        <div className="demo-hint">
          <strong>Demo customer</strong>
          <span>customer@streampulse.io · Customer12345!</span>
        </div>
        <p className="auth-switch">
          New to StreamPulse? <Link to="/register">Create an account</Link>
        </p>
      </form>
    </div>
  );
}
