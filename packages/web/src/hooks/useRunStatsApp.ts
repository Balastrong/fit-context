import { useEffect } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { errorMessage } from "../services/api.ts";
import { fetchRuns } from "../services/runs.ts";
import {
  selectionToSearch,
  searchToSelection,
  type Selection,
} from "../services/run-types.ts";

export function useRunStatsApp() {
  const search = useSearch({ from: "/" });
  const navigate = useNavigate({ from: "/" });
  const selection = searchToSelection(search);

  function setSelection(next: Selection | null) {
    void navigate({ search: selectionToSearch(next) });
  }

  const runsQuery = useQuery({
    queryKey: ["runs", selection],
    queryFn: () => fetchRuns(selection as Selection),
    enabled: selection !== null,
  });

  useEffect(() => {
    if ("serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js");
  }, []);

  useEffect(() => {
    if (runsQuery.error) toast.error(errorMessage(runsQuery.error));
  }, [runsQuery.error]);

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Could not copy");
    }
  }

  return {
    fetching: runsQuery.isFetching,
    selection,
    result: runsQuery.data,
    hasRunError: runsQuery.isError,
    selectRun: setSelection,
    copyText,
  };
}
