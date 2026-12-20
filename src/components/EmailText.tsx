/**
 * An email address that, on a narrow screen with large text, may break after the "@" and before
 * the last "." instead of at a random letter. Copying it or reading it aloud gives the plain address.
 */
export function EmailText({ email }: { email: string }) {
  const at = email.indexOf("@");
  const dot = email.lastIndexOf(".");
  if (at < 1 || dot < at) return <>{email}</>;
  return (
    <>
      {email.slice(0, at + 1)}
      <wbr />
      {email.slice(at + 1, dot)}
      <wbr />
      {email.slice(dot)}
    </>
  );
}
