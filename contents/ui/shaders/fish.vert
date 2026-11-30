// Bends a fish as its tail beats.
//
// UV0 and UV1 are not texture coordinates here. UV0.x is how far the vertex
// swings and UV0.y where in the beat it does so, so that the swing travels down
// the body as a wave. `swing` is the beat as an angle and `swingAxis` the
// direction the body bends in: sideways for fish, up and down for the dolphin
// and the whale. UV1.x is how far the vertex trails up or down when the fish
// tips (only the shark has any), scaled by `flex`.

VARYING vec3 vertexColor;

void MAIN()
{
    VERTEX += swingAxis * (UV0.x * sin(swing - UV0.y));
    VERTEX.y += UV1.x * flex;
    vertexColor = COLOR.rgb;
}
