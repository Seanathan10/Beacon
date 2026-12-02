import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import NotFound from "./NotFound";

describe("NotFound", () => {
    it("renders for an unknown URL and links back to the map", () => {
        const router = createMemoryRouter([{ path: "*", element: <NotFound /> }], {
            initialEntries: ["/definitely/not/a/page"],
        });
        render(<RouterProvider router={router} />);

        expect(screen.getByRole("heading", { name: /page not found/i })).toBeTruthy();
        expect(screen.getByRole("link", { name: /back to the map/i }).getAttribute("href")).toBe("/home");
    });
});
