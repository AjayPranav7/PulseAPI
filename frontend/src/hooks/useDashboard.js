import {
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";

import { api } from "../services/api";

export const REFRESH_INTERVAL = 30000;

export default function useDashboard(
  pollingEnabled
) {
  const [overview, setOverview] = useState(null);
  const [monitors, setMonitors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(true);

  const [dashboardError, setDashboardError] =
    useState("");

  const [lastUpdated, setLastUpdated] =
    useState(null);

  const requestRef = useRef(null);

  // Retrieve dashboard data.
  const fetchDashboard = useCallback(() => {
    // Cancel the previous request.
    requestRef.current?.abort();

    const controller = new AbortController();

    requestRef.current = controller;

    return Promise.all([
      api.getOverview(controller.signal),
      api.getAllAnalytics(controller.signal),
    ])
      .then(([overviewData, monitorData]) => {
        // Ignore outdated or cancelled requests.
        if (
          requestRef.current !== controller ||
          controller.signal.aborted
        ) {
          return;
        }

        setOverview(overviewData);
        setMonitors(monitorData);
        setDashboardError("");
        setLastUpdated(new Date());
      })
      .catch((err) => {
        if (
          requestRef.current === controller &&
          !controller.signal.aborted
        ) {
          controller.abort();

          setDashboardError(
            `Dashboard refresh failed: ${err.message}`
          );
        }
      })
      .finally(() => {
        if (requestRef.current === controller) {
          requestRef.current = null;

          setLoading(false);
          setRefreshing(false);
        }
      });
  }, []);

  // Manage manual and background refreshes.
  const loadDashboard = useCallback(
    async ({ background = false } = {}) => {
      // Prevent overlapping background requests.
      if (background && requestRef.current) {
        return;
      }

      if (!background) {
        setLoading(true);
      }

      setRefreshing(true);

      await fetchDashboard();
    },
    [fetchDashboard]
  );

  // Initial dashboard retrieval.
  useEffect(() => {
    fetchDashboard();

    return () => {
      const controller = requestRef.current;

      requestRef.current = null;
      controller?.abort();
    };
  }, [fetchDashboard]);

  // Automatic background refresh.
  useEffect(() => {
    if (!pollingEnabled) {
      return;
    }

    const intervalId = setInterval(() => {
      loadDashboard({ background: true });
    }, REFRESH_INTERVAL);

    return () => {
      clearInterval(intervalId);
    };
  }, [pollingEnabled, loadDashboard]);

  function clearDashboardError() {
    setDashboardError("");
  }

  return {
    overview,
    monitors,
    loading,
    refreshing,
    dashboardError,
    lastUpdated,
    loadDashboard,
    clearDashboardError,
  };
}