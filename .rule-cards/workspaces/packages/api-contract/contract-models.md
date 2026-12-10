<!-- Generated from .rule-library/workspaces/packages/api-contract/contract-models.md by `yarn rules:build` — edit the library file, never this one. Rule body: ab3d0f31c946 -->

# A Contract's Definition Is the Model

This rule binds the contract package, the api that implements it and the frontend apps that consume
it.

- **Where `@larder/api-contract` defines a concept, that definition is the model.**
- **Never declare a second type of this repository's own for the same concept**, with other names, members, member values or units.
- **Never write a function whose job is to convert one such type into another.**
- **A class that a framework requires to describe the model implements the model's type**, so the compiler holds the class to it and no converter is written.
- **An enum of a contract model is declared in the contract beside the model**, and the api imports it from there.
- **A fact about the domain is never a consumer's derivation.**

Full rule: .rule-library/workspaces/packages/api-contract/contract-models.md
