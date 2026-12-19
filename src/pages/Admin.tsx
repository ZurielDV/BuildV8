import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminCategorySuggestions } from '../components/CategorySuggestions';
import { Box, Empty, ErrorNotice, Loading, SOFTWARE_SELECT } from '../components/ui';
import { useAuth } from '../lib/auth';
import { SOFTWARE_BUCKET, supabase } from '../lib/supabase';
import type { Software } from '../lib/types';
import { formatBytes, timeAgo } from '../lib/util';

interface Report {
  id: string;
  reason: string;
  details: string | null;
  created_at: string;
  software: Pick<Software, 'id' | 'name' | 'version' | 'status'> | null;
  profiles: { username: string } | null;
}

export default function Admin() {
  const { profile, loading } = useAuth();
  const [pending, setPending] = useState<Software[] | null>(null);
  const [reports, setReports] = useState<Report[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [{ data: p, error: pe }, { data: r, error: re }] = await Promise.all([
      supabase.from('software').select(SOFTWARE_SELECT).eq('status', 'pending').order('created_at'),
      supabase.from('reports').select('*, software(id, name, version, status), profiles!reports_reporter_id_fkey(username)').eq('resolved', false).order('created_at'),
    ]);
    if (pe || re) setError((pe ?? re)!.message);
    setPending((p ?? []) as Software[]);
    setReports((r ?? []) as unknown as Report[]);
  }, []);

  useEffect(() => { if (profile?.is_admin) load(); }, [profile, load]);

  if (loading) return <Loading />;
  if (!profile?.is_admin) return <Box title="Admins Only">You need to be an admin to see this page.</Box>;

  async function moderate(sw: Software, status: 'approved' | 'rejected') {
    const reason = status === 'rejected' ? window.prompt(`Why is ${sw.name} being rejected? (The uploader will see this.)`) : null;
    if (status === 'rejected' && reason === null) return;
    const { error: err } = await supabase.rpc('moderate_software', { sid: sw.id, new_status: status, reason });
    if (err) setError(err.message); else load();
  }

  async function fetchFile(sw: Software) {
    const { data, error: err } = await supabase.storage.from(SOFTWARE_BUCKET).createSignedUrl(sw.file_path, 120, { download: sw.file_name });
    if (err || !data) setError(err?.message ?? 'Could not get the file'); else window.location.href = data.signedUrl;
  }

  async function resolve(id: string) {
    const { error: err } = await supabase.from('reports').update({ resolved: true }).eq('id', id);
    if (err) setError(err.message); else load();
  }

  return (
    <>
      <ErrorNotice error={error} />
      <div className="notice info">
        Before approving, download the file and check its SHA-256 checksum on{' '}
        <a href="https://www.virustotal.com/gui/home/search" target="_blank" rel="noopener noreferrer">VirusTotal</a> (paste the checksum into
        the search box). Only approve software whose licence allows it to be shared.
      </div>
      <Box title={`Waiting for Review (${pending?.length ?? '…'})`} bodyless>
        {pending === null ? <Loading /> : pending.length ? (
          <table className="table">
            <thead><tr><th>Program</th><th>File</th><th>Uploaded</th><th></th></tr></thead>
            <tbody>
              {pending.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link to={`/software/${s.id}`}><b>{s.name}</b> {s.version}</Link>
                    <div className="small muted">{s.licence} · by {s.profiles?.username}</div>
                  </td>
                  <td className="small">
                    {s.file_name} ({formatBytes(s.file_size)})
                    <div className="checksum" style={{ maxWidth: 220 }}>{s.sha256}</div>
                  </td>
                  <td className="small">{timeAgo(s.created_at)}</td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn btn-grey btn-small" onClick={() => fetchFile(s)}>Get file</button>{' '}
                    <a className="btn btn-grey btn-small" href={`https://www.virustotal.com/gui/file/${s.sha256}`} target="_blank" rel="noopener noreferrer">VirusTotal</a>{' '}
                    <button className="btn btn-green btn-small" onClick={() => moderate(s, 'approved')}>Approve</button>{' '}
                    <button className="btn btn-red btn-small" onClick={() => moderate(s, 'rejected')}>Reject</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty>Nothing waiting. Nice work!</Empty>}
      </Box>
      <Box title={`Open Reports (${reports?.length ?? '…'})`} bodyless>
        {reports === null ? <Loading /> : reports.length ? (
          <table className="table">
            <thead><tr><th>File</th><th>Reason</th><th>Reported</th><th></th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{r.software ? <Link to={`/software/${r.software.id}`}><b>{r.software.name}</b> {r.software.version}</Link> : <span className="muted">Deleted</span>}</td>
                  <td><b>{r.reason}</b>{r.details && <div className="small prewrap">{r.details}</div>}</td>
                  <td className="small">{timeAgo(r.created_at)} by {r.profiles?.username ?? 'unknown'}</td>
                  <td className="right"><button className="btn btn-grey btn-small" onClick={() => resolve(r.id)}>Mark resolved</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty>No open reports.</Empty>}
      </Box>
      <AdminCategorySuggestions />
    </>
  );
}
