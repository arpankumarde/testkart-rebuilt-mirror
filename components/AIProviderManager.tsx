import React, { useState } from "react";
import { Brain, AlertTriangle } from "lucide-react";
import {
  useAdminAISettingsQuery,
  useAdminClaudeTestMutation,
  useUpdateAIProviderMutation,
} from "../helpers/useAdminAISettings";
import { AI_PROVIDER_LABELS, AI_PROVIDERS, CLAUDE_TASK_TEXT, type AiProvider } from "../helpers/aiModels";
import { RadioGroup, RadioGroupItem } from "./RadioGroup";
import { Button } from "./Button";
import { Skeleton } from "./Skeleton";
import { Badge } from "./Badge";
import styles from "./AIProviderManager.module.css";

const PROVIDER_TEXT: Record<AiProvider, string> = {
  deepseek: "Low cost. If it stops working, Floot AI answers until it is back.",
  claude: "Higher quality at a higher cost. If it stops working, DeepSeek answers until it is back.",
};

export const AIProviderManager = ({ className }: { className?: string }) => {
  const { data: settings, isLoading, error } = useAdminAISettingsQuery();
  const update = useUpdateAIProviderMutation();
  const test = useAdminClaudeTestMutation();
  const [pickedProvider, setPickedProvider] = useState<AiProvider | null>(null);

  if (isLoading) return <AIProviderManagerSkeleton className={className} />;

  if (error || !settings) {
    return (
      <div className={`${styles.container} ${className || ""}`}>
        <div className={styles.errorState}>
          <AlertTriangle size={24} />
          <h3>Could not load the AI settings</h3>
          <p>{error instanceof Error ? error.message : "Refresh the page to try again."}</p>
        </div>
      </div>
    );
  }

  const provider = pickedProvider ?? settings.aiProvider;
  const configured: Record<AiProvider, boolean> = {
    deepseek: settings.deepseekConfigured,
    claude: settings.claudeConfigured,
  };
  const hasChanged = provider !== settings.aiProvider;

  const save = () => update.mutate({ aiProvider: provider }, { onSuccess: () => setPickedProvider(null) });

  return (
    <div className={`${styles.container} ${className || ""}`}>
      <div className={styles.header}>
        <Brain className={styles.headerIcon} size={24} />
        <div>
          <h2 className={styles.title}>AI provider</h2>
          <p className={styles.description}>
            Runs every teacher and admin AI tool: questions, listings, rewrites, exam pages and current affairs quizzes. A
            change applies from the next request. The revenue autopilot has its own choice on its Settings tab.
          </p>
        </div>
      </div>

      <RadioGroup
        aria-label="AI provider"
        onValueChange={(value: string) => setPickedProvider(value as AiProvider)}
        value={provider}
        className={styles.radioGroupContainer}
        disabled={update.isPending}
      >
        {AI_PROVIDERS.map((key) => (
          <label key={key} htmlFor={`${key}-provider`} className={styles.radioOption}>
            <div className={styles.radioInputWrapper}>
              <RadioGroupItem value={key} id={`${key}-provider`} />
            </div>
            <div className={styles.radioDetails}>
              <div className={styles.radioHeader}>
                <span className={styles.radioLabel}>{AI_PROVIDER_LABELS[key]}</span>
                {settings.aiProvider === key && <Badge variant="success">In use</Badge>}
                <Badge variant={configured[key] ? "secondary" : "warning"}>{configured[key] ? "Key added" : "Key missing"}</Badge>
              </div>
              <p className={styles.radioDescription}>{PROVIDER_TEXT[key]}</p>
            </div>
          </label>
        ))}
      </RadioGroup>

      {provider === "claude" && (
        <div className={styles.modelBox}>
          {[CLAUDE_TASK_TEXT.main, CLAUDE_TASK_TEXT.small].map(({ label, jobs }) => (
            <div key={label}>
              <span className={styles.radioLabel}>{label}</span>
              <p className={styles.radioDescription}>{jobs}</p>
            </div>
          ))}
          <Button
            variant="outline"
            className={styles.testButton}
            onClick={() => test.mutate()}
            disabled={!settings.claudeConfigured || test.isPending}
          >
            {test.isPending ? "Testing..." : "Test Claude"}
          </Button>
          {test.data && (
            <div role="status">
              {test.data.replies.map((reply) => (
                <p key={reply.label} className={styles.testResult}>
                  {reply.label} answered in {(reply.ms / 1000).toFixed(1)}s: {reply.text}
                </p>
              ))}
            </div>
          )}
          {test.error && (
            <p className={styles.testError} role="alert">
              {test.error instanceof Error ? test.error.message : "The test failed. Try again."}
            </p>
          )}
        </div>
      )}

      {!configured[provider] && (
        <div className={styles.warningBox}>
          <AlertTriangle size={20} className={styles.warningIcon} />
          <p>The {AI_PROVIDER_LABELS[provider]} API key has not been added yet, so it cannot be switched on.</p>
        </div>
      )}

      <div className={styles.actions}>
        <Button onClick={save} disabled={!hasChanged || !configured[provider] || update.isPending}>
          {update.isPending ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </div>
  );
};

const AIProviderManagerSkeleton = ({ className }: { className?: string }) => (
  <div className={`${styles.container} ${className || ""}`} aria-busy="true">
    <Skeleton style={{ width: "min(300px, 100%)", height: "28px" }} />
    <Skeleton style={{ width: "100%", height: "84px" }} />
    <Skeleton style={{ width: "100%", height: "84px" }} />
  </div>
);