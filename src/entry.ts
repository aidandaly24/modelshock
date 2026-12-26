// The visual experiment is a standalone, sample-only route.
if(new URLSearchParams(location.search).get('example')==='xray'){
  document.body.replaceChildren()
  void import('./xray/story.ts')
} else {
  void import('./main.ts')
}
