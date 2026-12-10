<!-- Generated from .rule-library/code-quality/react-router/route-containers.md by `yarn rules:build` — edit the library file, never this one. Rule body: 39ceeff4bb3d -->

# Route Containers

A route's containers are known before its loader's deferred data is, so they render with the route's
first response. The general requirement, that a container renders in every state of the region it
holds and when a region needs one, is
`docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`. This rule places React
Router's streaming constructs relative to that container.

## The Container Renders With the First Response
- **A route's containers render in the route component with its first response, never from an `Await`'s render function or its `errorElement`.**
- **The `Suspense` and `Await` that stream a loader's deferred data, and the `Await`'s `errorElement`, sit inside the container**, so the fallback, the resolved data and the error each fill the frame the first response drew.

Full rule: .rule-library/code-quality/react-router/route-containers.md
