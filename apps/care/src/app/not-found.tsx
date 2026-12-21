export default function NotFound() {
  return (
    <main id="main" className="container-page py-12">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-2">That page does not exist, or you do not have access to it.</p>
      <p className="mt-4">
        <a className="link" href="/">
          To the home page
        </a>
      </p>
    </main>
  );
}
