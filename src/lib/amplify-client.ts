import { Amplify } from 'aws-amplify';

let configuration: Promise<boolean> | null = null;

export function configureAmplifyClient() {
  if (!configuration) {
    configuration = fetch('/amplify_outputs.json', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return false;
        const outputs: unknown = await response.json();
        if (!outputs || typeof outputs !== 'object') {
          throw new Error('Amplify outputs are invalid.');
        }
        Amplify.configure(outputs);
        return true;
      });
  }
  return configuration;
}
