import { useState } from "react";
import { X, LoaderCircle } from "lucide-react";

const MIN_CHECK_INTERVAL = Number(
  import.meta.env.VITE_MIN_CHECK_INTERVAL || 30,
);

const defaultValues = {
  name: "",
  url: "",
  expected_status: 200,
  check_interval: Math.max(60, MIN_CHECK_INTERVAL),
  timeout: 10,
  is_active: true,
};

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-2.5 text-slate-100 outline-none focus:border-sky-400 disabled:opacity-50";

export default function APIForm({ initialData, onSubmit, onClose }) {
  const [formData, setFormData] = useState(
    initialData
      ? {
          name: initialData.name,
          url: initialData.url,
          expected_status: initialData.expected_status,
          check_interval: initialData.check_interval,
          timeout: initialData.timeout,
          is_active: initialData.is_active,
        }
      : { ...defaultValues },
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  function handleChange(event) {
    const { name, value, type, checked } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!formData.name.trim()) {
      setError("API name is required.");
      return;
    }

    try {
      const url = new URL(formData.url.trim());

      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        (url.port && url.port !== "443")
      ) {
        setError(
          "Enter a valid HTTPS URL without credentials or custom ports.",
        );
        return;
      }
    } catch {
      setError("Enter a valid API URL.");
      return;
    }

    const payload = {
      name: formData.name.trim(),
      url: formData.url.trim(),
      expected_status: Number(formData.expected_status),
      check_interval: Number(formData.check_interval),
      timeout: Number(formData.timeout),
      is_active: formData.is_active,
    };

    setSubmitting(true);

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-form-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-[#151e2e] p-6 shadow-2xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2
            id="api-form-title"
            className="text-xl font-semibold text-slate-100"
          >
            {initialData ? "Edit API" : "Add New API"}
          </h2>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close form"
            className="text-slate-400 hover:text-white disabled:opacity-50"
          >
            <X size={22} />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-400"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset disabled={submitting} className="space-y-4">
            <div>
              <label
                htmlFor="name"
                className="mb-2 block text-sm text-slate-300"
              >
                API Name
              </label>

              <input
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="GitHub API"
                required
                maxLength={100}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="url"
                className="mb-2 block text-sm text-slate-300"
              >
                API URL
              </label>

              <input
                id="url"
                type="url"
                name="url"
                value={formData.url}
                onChange={handleChange}
                placeholder="https://api.github.com/"
                required
                maxLength={2048}
                className={inputClass}
              />

              <p className="mt-2 text-xs text-slate-500">
                Supported hosts: JSONPlaceholder, GitHub API and httpbin.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="expected_status"
                  className="mb-2 block text-sm text-slate-300"
                >
                  Expected Status
                </label>

                <input
                  id="expected_status"
                  type="number"
                  name="expected_status"
                  value={formData.expected_status}
                  onChange={handleChange}
                  min={100}
                  max={599}
                  step={1}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="check_interval"
                  className="mb-2 block text-sm text-slate-300"
                >
                  Check Interval (sec)
                </label>

                <input
                  id="check_interval"
                  type="number"
                  name="check_interval"
                  value={formData.check_interval}
                  onChange={handleChange}
                  min={MIN_CHECK_INTERVAL}
                  max={86400}
                  step={1}
                  required
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="timeout"
                className="mb-2 block text-sm text-slate-300"
              >
                Timeout (sec)
              </label>

              <input
                id="timeout"
                type="number"
                name="timeout"
                value={formData.timeout}
                onChange={handleChange}
                min={1}
                max={30}
                step={1}
                required
                className={inputClass}
              />
            </div>

            <label className="flex items-center gap-3 text-sm text-slate-300">
              <input
                type="checkbox"
                name="is_active"
                checked={formData.is_active}
                onChange={handleChange}
                className="h-4 w-4 accent-sky-500"
              />
              Enable automatic monitoring
            </label>
          </fieldset>

          <div className="flex justify-end gap-3 border-t border-slate-700 pt-5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-lg border border-slate-700 px-4 py-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {submitting && (
                <LoaderCircle size={16} className="animate-spin" />
              )}

              {submitting
                ? "Saving..."
                : initialData
                  ? "Save Changes"
                  : "Add API"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
