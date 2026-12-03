import { WorkspaceHeader } from "@/components/workspace-header";

export function BrokerHeader({ brokerAccess }: { brokerAccess: "active" | "expired" | "other" }) {
  return <WorkspaceHeader role="broker" brokerAccess={brokerAccess} />;
}
