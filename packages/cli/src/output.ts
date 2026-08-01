import clipboard from "clipboardy";

interface OutputDependencies {
  write(output: string): void;
  copy(output: string): Promise<void>;
}

const defaultDependencies: OutputDependencies = {
  write: (output) => process.stdout.write(output),
  copy: (output) => clipboard.write(output),
};

export async function writeOutput(
  output: string,
  copyToClipboard: boolean,
  dependencies: OutputDependencies = defaultDependencies,
): Promise<void> {
  dependencies.write(output);
  if (!copyToClipboard) return;

  await dependencies.copy(output);
  const separator = output && !output.endsWith("\n") ? "\n" : "";
  dependencies.write(`${separator}Output copied to clipboard.\n`);
}
