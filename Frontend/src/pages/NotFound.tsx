import { Link } from "react-router";

/** Catch-all route: replaces React Router's default developer error page for unknown URLs. */
export default function NotFound() {
    return (
        <div className="flex min-h-screen w-full items-center justify-center bg-white px-6 dark:bg-neutral-900">
            <div className="flex max-w-sm flex-col items-center gap-4 text-center">
                <h1 className="text-lg font-semibold text-neutral-800 dark:text-neutral-100">Page not found</h1>
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    That page doesn’t exist or may have moved.
                </p>
                <Link
                    to="/home"
                    className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-600"
                >
                    Back to the map
                </Link>
            </div>
        </div>
    );
}
