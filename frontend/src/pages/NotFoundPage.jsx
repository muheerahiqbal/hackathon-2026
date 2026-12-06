import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return <div className="not-found"><span>404</span><h1>This page moved.</h1><p>Return home and continue with Sahulat.</p><Link className="button" to="/">Back to home</Link></div>;
}
