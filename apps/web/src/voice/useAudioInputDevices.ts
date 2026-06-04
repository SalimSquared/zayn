import { useState, useEffect, useCallback } from 'react';

export interface AudioDevice {
  deviceId: string;
  label: string;
}

export function useAudioInputDevices() {
  const [devices, setDevices] = useState<AudioDevice[]>([]);
  const [permissionState, setPermissionState] = useState<PermissionState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDevices = useCallback(async () => {
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = allDevices
        .filter((d) => d.kind === 'audioinput')
        .map((d) => ({
          deviceId: d.deviceId,
          label: d.label || 'Unknown Microphone (Permission Required)',
        }));
      setDevices(audioInputs);
    } catch (err) {
      setError('Failed to enumerate devices');
    }
  }, []);

  const requestMicPermission = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Stop the stream immediately, we just needed permission to see labels
      stream.getTracks().forEach((track) => track.stop());
      setPermissionState('granted');
      await fetchDevices();
    } catch (err) {
      setPermissionState('denied');
      setError('Microphone permission denied');
    }
  }, [fetchDevices]);

  useEffect(() => {
    // Check current permission state if possible
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'microphone' as PermissionName })
        .then((status) => {
          setPermissionState(status.state);
          status.onchange = () => {
            setPermissionState(status.state);
            fetchDevices();
          };
        })
        .catch(() => {
          // Firefox doesn't support 'microphone' in permissions.query sometimes
          setPermissionState(null);
        });
    }

    fetchDevices();

    // Listen for device changes (e.g. plugging in a USB mic)
    navigator.mediaDevices.addEventListener('devicechange', fetchDevices);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', fetchDevices);
    };
  }, [fetchDevices]);

  return {
    devices,
    permissionState,
    error,
    refreshDevices: fetchDevices,
    requestMicPermission,
  };
}
