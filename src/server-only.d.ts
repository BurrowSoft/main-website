// "server-only" comes with Next (next/dist/compiled/server-only): Next's build makes it empty in server code and an
// error in client code. Its types aren't shipped, so this declares it. The tests alias it to Next's empty module.
declare module "server-only" {}
