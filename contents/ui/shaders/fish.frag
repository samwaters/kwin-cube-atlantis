// The colour of the fish times the shade of the part, which is stored per
// vertex (see models.js).

VARYING vec3 vertexColor;

void MAIN()
{
    BASE_COLOR = vec4(tint.rgb * vertexColor, 1.0);
    ROUGHNESS = 0.45;
    METALNESS = 0.0;
}
