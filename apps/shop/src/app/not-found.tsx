import { SearchBox } from "@pharmacy/ui/SearchBox";

export default function NotFound() {
  return (
    <div className="container-page py-12">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-2">That page does not exist (any more). The search may help you find what you are looking for.</p>
      <div className="mt-4 max-w-xl">
        <SearchBox />
      </div>
      <p className="mt-4">
        <a className="link" href="/">
          To the home page
        </a>{" "}
        ·{" "}
        <a className="link" href="/hilfe">
          Help
        </a>
      </p>
    </div>
  );
}
