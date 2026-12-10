import { useState } from 'preact/hooks';
import { useI18n } from '../i18n/context';

interface CopyButtonProps {
  text: string;
  label: string;
  disabled?: boolean;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for browsers that block the clipboard API (for example over file://).
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export function CopyButton({ text, label, disabled }: CopyButtonProps) {
  const { t } = useI18n();
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  return (
    <button
      type="button"
      class="copy"
      disabled={disabled}
      onClick={async () => {
        setState((await copyText(text)) ? 'done' : 'fail');
        setTimeout(() => setState('idle'), 1500);
      }}
    >
      {state === 'done' ? t.copy.copied : state === 'fail' ? t.copy.failed : label}
    </button>
  );
}
